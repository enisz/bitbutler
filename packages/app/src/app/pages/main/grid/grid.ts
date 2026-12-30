import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  type CellContextMenuEvent,
  type ColumnState,
  type FilterModel,
  type GridApi,
  type GridOptions,
  type RowClickedEvent,
  type RowDoubleClickedEvent,
} from 'ag-grid-community';
import { Subject, filter, firstValueFrom, skip, throttleTime } from 'rxjs';
import { GRID_DARK_THEME, GRID_LIGHT_THEME } from '../../../app.const';
import { GridRowNavigationDirective } from '../../../directives/grid-row-navigation';
import { LongPressDirective } from '../../../directives/long-press';
import { TorrentListGridSettings } from '../../../models/torrent-list-grid.model';
import { Torrent } from '../../../models/torrent.model';
import { BackService } from '../../../services/back.service';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { DateFormatService } from '../../../services/date-format.service';
import { FilterService, matchesExternalFilters } from '../../../services/filter.service';
import { GridStateService } from '../../../services/grid-state.service';
import { GridViewStoreService } from '../../../services/grid-view-store.service';
import { PlatformService } from '../../../services/platform.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentNotesService } from '../../../services/torrent-notes.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { UiFormatService } from '../../../services/ui-format.service';
import { ColumnPanel } from './column-panel/column-panel';
import { getFormattedCellValue } from './context-menu/cell-value-formatter.util';
import { GridContextMenuService } from './context-menu/grid-context-menu.service';
import { GridGroupsService, isGroupRow } from './grid-groups.service';
import { GridInlineEditService } from './grid-inline-edit.service';
import { GridKeyboardNavService } from './grid-keyboard-nav.service';
import { GridPinService } from './grid-pin.service';
import { getGridColDefs, getGridOptions } from './grid.lib';

@Component({
  selector: 'app-grid',
  standalone: true,
  imports: [LongPressDirective, AgGridAngular, ColumnPanel, GridRowNavigationDirective],
  providers: [
    GridStateService,
    GridContextMenuService,
    GridKeyboardNavService,
    GridPinService,
    GridGroupsService,
    GridInlineEditService,
  ],
  templateUrl: './grid.html',
  styleUrls: ['./grid.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Grid implements AfterViewInit {
  @ViewChild(AgGridAngular) agGrid!: AgGridAngular;

  public readonly isTouch = inject(PlatformService).isTouch;

  private readonly selectionStore = inject(SelectionStoreService);
  private readonly filterService = inject(FilterService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridStateService = inject(GridStateService);
  private readonly gridContextMenuService = inject(GridContextMenuService);
  private readonly themeService = inject(ThemeService);
  private readonly uiFormatService = inject(UiFormatService);
  private readonly dateFormatService = inject(DateFormatService);
  private readonly gridViewStoreService = inject(GridViewStoreService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly torrentListGridSettingsService = inject(TorrentListGridSettingsService);
  private readonly torrentListStateService = inject(TorrentListStateService);
  private readonly translateService = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly keyboardNavService = inject(GridKeyboardNavService);
  private readonly gridPinService = inject(GridPinService);
  private readonly gridGroups = inject(GridGroupsService);
  private readonly qbPollingService = inject(QbPollingService);
  private readonly gridInlineEditService = inject(GridInlineEditService);
  private readonly torrentStoreService = inject(TorrentStoreService);

  private readonly saveGridState$ = new Subject<void>();

  private readonly torrentNotes = inject(TorrentNotesService);

  private api: GridApi<Torrent> | null = null;
  private editPauseToken: symbol | null = null;
  private isProgrammaticSelection = false;
  private isApplyingFilterFromService = false;
  private hasLoadedInitialState = false;
  private isRestoringGridState = false;
  private highlightedSearch = '';

  /** The grid whose columns the open panel shows; null while the panel is closed. */
  protected readonly panelApi = signal<GridApi<Torrent> | null>(null);

  public readonly theme = this.themeService.effectiveMode;
  public gridOptions: GridOptions<Torrent>;

  private readonly compactRows = signal(false);
  public readonly currentTheme = computed(() => {
    const base = this.theme() === 'dark' ? GRID_DARK_THEME : GRID_LIGHT_THEME;
    return this.compactRows() ? base.withParams({ spacing: 4, rowHeight: 32 }) : base;
  });

  @HostListener('window:keyup', ['$event'])
  public onKeyUp(event: KeyboardEvent): void {
    this.keyboardNavService.onKeyUp(event);
  }

  @HostListener('window:keydown', ['$event'])
  public onKeyDown(event: KeyboardEvent): void {
    this.keyboardNavService.onKeyDown(event);
  }

  constructor() {
    // Like the cards: a selection left behind would be exported or acted on from places where
    // nobody can see it (settings, for one).
    this.destroyRef.onDestroy(() => this.selectionStore.clear());

    inject(BackService).closeWhile(
      () => this.panelApi() !== null,
      () => this.panelApi.set(null),
    );

    this.gridOptions = getGridOptions(
      this.contextMenuService,
      this.selectionStore,
      this.filterService,
      this.gridStateService,
      this.gridContextMenuService,
      this.uiFormatService,
      this.translateService,
      this.torrentStoreService,
      {
        getHasLoadedInitialState: () => this.hasLoadedInitialState,
        getIsRestoringGridState: () => this.isRestoringGridState,
        setIsRestoringGridState: (v) => (this.isRestoringGridState = v),
        setHasLoadedInitialState: (v) => (this.hasLoadedInitialState = v),
        queueSave: this.queueSave,
        onSorted: (colId, sort, columnState) =>
          this.torrentListStateService.syncFromGrid(colId, sort, columnState),
        updateInViewCount: this.updateInViewCount,
        deselectHiddenRows: this.deselectHiddenRows,
        getLatestFilters: () => this.filterService.external(),
        postSortRows: this.gridGroups.postSortRows,
        getNote: (hash) => this.torrentNotes.textOf(hash),
        getIsApplyingFilterFromService: () => this.isApplyingFilterFromService,
        setIsApplyingFilterFromService: (v) => (this.isApplyingFilterFromService = v),
        handleCellRightClick: this.handleCellRightClick,
        handleRowDoubleClick: this.handleRowDoubleClick,
        handleRowClick: this.handleRowClick,
        isTouch: this.isTouch(),
        onApiReady: (api) => {
          this.keyboardNavService.init(api);
          this.gridGroups.init(api);
          this.gridPinService.init(api);
          this.api = api;
        },
        getIsProgrammaticSelection: () => this.isProgrammaticSelection,
        applyDbSettings: async () => {
          const settings = await firstValueFrom(this.torrentListGridSettingsService.asObservable());
          if (settings) this.applyGridSettings(settings);
        },
        handleCellValueChanged: (e) => void this.gridInlineEditService.handleCellValueChanged(e),
        onCellEditingStarted: () => {
          this.editPauseToken = this.qbPollingService.pause();
        },
        onCellEditingStopped: () => {
          if (this.editPauseToken !== null) {
            this.qbPollingService.resume(this.editPauseToken);
            this.editPauseToken = null;
          }
        },
        openColumnPanel: this.openColumnPanel,
      },
    );

    effect(() => {
      const selectedTorrents = this.selectionStore.selected();
      if (this.isProgrammaticSelection || !this.api) return;

      const gridSelection = this.api.getSelectedRows();

      if (this.areSelectionsEqual(gridSelection, selectedTorrents)) {
        return;
      }

      const selectedHashes = new Set(selectedTorrents.map((t) => t.hash));
      const syncNode = (node: {
        data?: Torrent;
        isSelected: () => boolean | undefined;
        setSelected: (v: boolean) => void;
      }) => {
        if (node.data) {
          const shouldBeSelected = selectedHashes.has(node.data.hash);
          if (node.isSelected() !== shouldBeSelected) {
            node.setSelected(shouldBeSelected);
          }
        }
      };
      this.api.forEachNode(syncNode);
      for (let i = 0; i < this.api.getPinnedTopRowCount(); i++) {
        const node = this.api.getPinnedTopRow(i);
        if (node) syncNode(node);
      }
      for (let i = 0; i < this.api.getPinnedBottomRowCount(); i++) {
        const node = this.api.getPinnedBottomRow(i);
        if (node) syncNode(node);
      }
    });

    toObservable(this.filterService.external)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(this.onExternalFilterChange);

    toObservable(this.filterService.columns)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(this.onColumnFilterChange);

    toObservable(this.torrentNotes.notes)
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.api?.refreshCells({ columns: ['note'] });
        if (this.api?.getColumn('note')?.getSort()) this.api.refreshClientSideRowModel('sort');
      });

    this.commandBusService.commands$
      .pipe(
        filter(
          (cmd): cmd is { type: 'UI_SCROLL_TO_TORRENT'; hash: string } =>
            cmd.type === 'UI_SCROLL_TO_TORRENT',
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(async ({ hash }) => {
        // A torrent a filter hides stays hidden: the filters are the user's, not ours to clear.
        const rowNode = this.api?.getRowNode(hash);
        const { data } = rowNode ?? {};
        if (
          data &&
          this.gridGroups.isClosed(data) &&
          matchesExternalFilters(data, this.filterService.external())
        ) {
          await this.gridGroups.reveal(data);
        }
        if (rowNode?.rowIndex != null) {
          this.selectionStore.setByHashes([hash]);
          this.api!.ensureIndexVisible(rowNode.rowIndex, 'middle');
        }
      });

    toObservable(this.dateFormatService.resolved)
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.api?.refreshCells({ force: true }));
  }

  private areSelectionsEqual(a: Torrent[], b: Torrent[]): boolean {
    if (a.length !== b.length) return false;
    const hashesA = new Set(a.map((t) => t.hash));
    return b.every((t) => hashesA.has(t.hash));
  }

  private applyGridSettings(settings: TorrentListGridSettings): void {
    if (!this.api || !settings) return;

    if (Array.isArray(settings.columnState) && !this.gridStateService.isOwn(settings.columnState)) {
      this.api.applyColumnState({ state: settings.columnState as ColumnState[], applyOrder: true });
    }

    this.api.setGridOption('pagination', settings.pagination);
    this.api.setGridOption('animateRows', settings.animateRows);
    this.api.setGridOption('animateColumnResizing', settings.animateColumns);
    this.api.setGridOption('suppressColumnMoveAnimation', !settings.animateColumns);
    this.compactRows.set(settings.compactRows ?? false);

    this.gridPinService.applyPinnedState(
      settings.pinnedTopHashes ?? [],
      settings.pinnedBottomHashes ?? [],
    );

    this.gridInlineEditService.applyEditableState(
      this.api,
      settings.rowDoubleClickAction === 'INLINE_EDIT',
    );
  }

  ngAfterViewInit(): void {
    this.saveGridState$.pipe(throttleTime(500, undefined, { trailing: true })).subscribe(() => {
      // The last one can come after the grid is gone.
      if (!this.api || this.api.isDestroyed()) return;
      void this.gridStateService.save(
        this.api,
        this.gridPinService.getPinnedTopHashes(),
        this.gridPinService.getPinnedBottomHashes(),
      );
    });

    this.torrentListGridSettingsService
      .asObservable()
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((settings) => this.applyGridSettings(settings));
    this.translateService.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.refreshColumnHeaders();
    });
  }

  deselectRows() {
    this.api?.deselectAll();
  }

  private openColumnPanel = () => this.panelApi.set(this.api);

  private queueSave = () => this.saveGridState$.next();
  /**
   * AG Grid keeps a row selected after a filter hides it; a bulk action must only touch rows
   * the user can see. Pinned rows are never filtered.
   */
  private deselectHiddenRows = () => {
    if (!this.api) return;
    const hidden = this.api.getSelectedNodes().filter((n) => !n.rowPinned && n.rowIndex == null);
    if (hidden.length > 0) this.api.setNodesSelected({ nodes: hidden, newValue: false });
  };

  private updateInViewCount = () =>
    this.gridViewStoreService.filteredCount.set(
      this.gridGroups.count() ?? this.api?.getDisplayedRowCount() ?? 0,
    );

  private onExternalFilterChange = async () => {
    if (!this.api) return;
    this.isApplyingFilterFromService = true;
    await new Promise((r) => setTimeout(r, 0));
    this.api.onFilterChanged();
    this.isApplyingFilterFromService = false;

    const { search } = this.filterService.external();
    if (search === this.highlightedSearch) return;
    this.highlightedSearch = search;
    // Forced: the values are the same, only the marks in them change.
    this.api.refreshCells({ columns: ['name'], force: true });
  };

  private onColumnFilterChange = (model: FilterModel) => {
    if (!this.api) return;
    this.isApplyingFilterFromService = true;
    this.api.setFilterModel(model);
    this.api.onFilterChanged();
    this.isApplyingFilterFromService = false;
  };

  /**
   * Touch, as the phone cards: a tap opens the details, or in selection mode toggles the row. A
   * mouse click is the grid's own (select, Ctrl and Shift).
   */
  private handleRowClick = (event: RowClickedEvent<Torrent>) => {
    if (!this.isTouch() || !event.data || isGroupRow(event.data)) return;
    if (this.torrentListStateService.selectionMode()) {
      this.selectionStore.toggleByHash(event.data.hash);
    } else {
      this.commandBusService.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash: event.data.hash });
    }
  };

  /**
   * Touch: a long press on a header opens its menu. On a row it selects the row and starts
   * selection mode, or toggles the row in it.
   */
  public onLongPress(press: MouseEvent): void {
    const target = press.target instanceof Element ? press.target : null;
    const colId = target?.closest('.ag-header-cell')?.getAttribute('col-id');
    const column = colId ? this.api?.getColumn(colId) : null;
    if (this.api && column) {
      this.contextMenuService.openAt(press.clientX, press.clientY, {
        items: this.gridContextMenuService.buildHeaderMenu(
          { api: this.api, column },
          this.openColumnPanel,
        ),
      });
      return;
    }

    const row = target?.closest('.ag-row:not(.ag-full-width-row)');
    const hash = row?.getAttribute('row-id');
    if (!hash) return;
    if (this.torrentListStateService.selectionMode()) this.selectionStore.toggleByHash(hash);
    else this.selectionStore.setByHashes([hash]);
  }

  private handleCellRightClick = async (event: CellContextMenuEvent<Torrent>) => {
    // A touch browser raises this on a long press, which already starts selection mode.
    if (!event.data || this.isTouch() || isGroupRow(event.data)) return;

    const currentSelection = this.selectionStore.selected();

    this.selectionStore.setByHashes(
      currentSelection.length <= 1
        ? [event.data.hash]
        : currentSelection.map((torrent) => torrent.hash),
    );

    this.contextMenuService.open({
      items: await this.gridContextMenuService.buildTorrentMenu({
        row: event.data,
        selected: this.selectionStore.selected(),
        rowPinned: event.node.rowPinned,
        cellValue: getFormattedCellValue(event),
        cellField: event.colDef.headerName,
      }),
    });
  };

  private handleRowDoubleClick = async (event: RowDoubleClickedEvent<Torrent>) => {
    // Touch has no double tap: a tap opens the details.
    if (!event.data || this.isTouch() || isGroupRow(event.data)) return;
    const settings = await firstValueFrom(this.torrentListGridSettingsService.asObservable());
    const action = settings?.rowDoubleClickAction ?? 'DETAILS';
    if (action === 'INLINE_EDIT') return;
    if (action === 'DETAILS')
      this.commandBusService.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash: event.data.hash });
    else if (action === 'SAVE_PATH' && event.data.content_path)
      this.commandBusService.emit({
        type: 'UI_OPEN_DESTINATION',
        remotePath: event.data.content_path,
        hash: event.data.hash,
      });
  };

  private refreshColumnHeaders(): void {
    if (!this.api) return;

    const columnState = this.api.getColumnState();
    this.api.setGridOption(
      'columnDefs',
      getGridColDefs(this.uiFormatService, this.translateService, this.torrentStoreService),
    );
    this.api.applyColumnState({ state: columnState, applyOrder: true });
  }
}
