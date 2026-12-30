import {
  DestroyRef,
  Directive,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import {
  ColDef,
  Column,
  ColumnHeaderContextMenuEvent,
  ColumnState,
  GridApi,
  GridOptions,
  GridReadyEvent,
} from 'ag-grid-community';
import { TimeagoFormatter } from 'ngx-timeago';
import { Subject, debounceTime, interval, map, startWith } from 'rxjs';
import { GRID_DARK_THEME, GRID_LIGHT_THEME, GRID_SHARED_OPTIONS } from '../../../../app.const';
import {
  DatepickerRangeFilter,
  DatepickerRangeFilterParams,
} from '../../../../components/column-filters/datepicker-range-filter/datepicker-range-filter';
import { DurationColumnFilter } from '../../../../components/column-filters/duration-column-filter/duration-column-filter';
import { BaseSettingsService } from '../../../../services/base-settings.service';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { DateFormatService } from '../../../../services/date-format.service';
import { ThemeService } from '../../../../services/theme.service';
import { GridContextMenuService } from '../../../main/grid/context-menu/grid-context-menu.service';
import { NoRowOverlay } from '../../../main/grid/overlays/no-row-overlay/no-row-overlay';
import { LogItem } from '../log-data.service';

const AGE_REFRESH_MS = 30_000;
const TEXT = 'pages.settings.tab.server-log.col';

/** The grid of a log: what the general and the peer log share. */
@Directive()
export abstract class LogGrid<E extends LogItem> {
  public readonly entries = input.required<E[]>();
  public readonly copyText = output<string>();

  protected readonly translateService = inject(TranslateService);
  private readonly dateFormat = inject(DateFormatService);
  private readonly timeago = inject(TimeagoFormatter);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridContextMenuService = inject(GridContextMenuService);

  /** Where the columns of this grid are kept. */
  protected abstract readonly settingsService: BaseSettingsService<{ columnState: ColumnState[] }>;
  public abstract readonly gridOptions: GridOptions<E>;
  /** The columns after the date and the time ago. */
  protected abstract buildOwnColDefs(): ColDef<E>[];
  /** What a click on an entry copies. */
  protected abstract textOf(entry: E): string;

  protected readonly mode = inject(ThemeService).effectiveMode;
  protected readonly dark = GRID_DARK_THEME;
  protected readonly light = GRID_LIGHT_THEME;
  protected readonly rowData = signal<E[]>([]);

  protected readonly lang = toSignal(
    this.translateService.onLangChange.pipe(
      map((event) => event.lang),
      startWith(this.translateService.getCurrentLang()),
    ),
  );
  // The settings pages stay mounted while the language or the date format changes on another.
  public readonly colDefs = computed(() => {
    this.lang();
    this.dateFormat.resolved();
    return this.buildColDefs();
  });

  private api: GridApi<E> | null = null;
  private isRestoring = false;
  /** The top row before an update, when the list is scrolled down: it is put back there after. */
  private anchorId: string | null = null;
  private readonly saveState$ = new Subject<void>();

  protected readonly baseOptions: GridOptions<E> = {
    ...GRID_SHARED_OPTIONS,
    getRowId: ({ data }) => String(data.id),
    // Selects like the torrent list.
    rowSelection: {
      mode: 'multiRow',
      checkboxes: false,
      headerCheckbox: false,
      enableClickSelection: 'enableSelection',
    },
    onRowClicked: ({ data, event }) => {
      const { ctrlKey, metaKey, shiftKey } = (event ?? {}) as Partial<MouseEvent>;
      // With a modifier the click only extends the selection; Enter copies it.
      if (data && !ctrlKey && !metaKey && !shiftKey) this.copyText.emit(this.textOf(data));
    },
    overlayComponentSelector: () => ({
      component: NoRowOverlay,
      params: {
        message: this.translateService.instant('pages.settings.tab.server-log.no-matches'),
      },
    }),
    // A row stays selected after a filter hides it, but Enter must only copy what is visible.
    onModelUpdated: ({ api }) => {
      const nodes = api.getSelectedNodes().filter((node) => node.rowIndex == null);
      if (nodes.length > 0) api.setNodesSelected({ nodes, newValue: false });
    },
    onRowDataUpdated: ({ api }) => {
      const node = this.anchorId === null ? undefined : api.getRowNode(this.anchorId);
      this.anchorId = null;
      if (node) api.ensureNodeVisible(node, 'top');
    },
    onColumnResized: (e) => {
      if (e.finished) this.queueSave();
    },
    onColumnMoved: () => this.queueSave(),
    onColumnPinned: () => this.queueSave(),
    onColumnVisible: () => this.queueSave(),
    onSortChanged: () => this.queueSave(),
    onColumnHeaderContextMenu: (e: ColumnHeaderContextMenuEvent<E>) => {
      if (!e.column) return;
      this.contextMenuService.open({
        items: this.gridContextMenuService.buildHeaderMenu(e),
        payload: {
          colId: e.column.getId(),
          displayName: e.api.getDisplayNameForColumn(e.column as Column, 'header'),
        },
      });
    },
  };

  constructor() {
    effect(() => {
      const entries = this.entries();
      untracked(() => {
        this.anchorId = this.topRowId();
        this.rowData.set(entries);
      });
    });

    this.saveState$
      .pipe(debounceTime(500), takeUntilDestroyed())
      .subscribe(() => void this.persistColumnState());

    interval(AGE_REFRESH_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.api?.refreshCells({ columns: ['age'], force: true });
        // The rows grow older, so another set of them may pass now.
        if (this.api?.getColumnFilterModel('age')) this.api.onFilterChanged();
      });

    inject(DestroyRef).onDestroy(() => (this.api = null));
  }

  public onGridReady(e: GridReadyEvent<E>): void {
    this.api = e.api;
    void this.restoreColumnState();
  }

  /** The texts of the selected rows, one per line, in the order of the list. */
  protected copySelected(): void {
    const nodes = this.api?.getSelectedNodes() ?? [];
    const texts = nodes
      .sort((a, b) => (a.rowIndex ?? 0) - (b.rowIndex ?? 0))
      .flatMap(({ data }) => (data ? [this.textOf(data)] : []));
    if (texts.length > 0) this.copyText.emit(texts.join('\n'));
  }

  private topRowId(): string | null {
    if (!this.api) return null;
    const { top } = this.api.getVerticalPixelRange();
    if (top <= 0) return null;
    // The first "displayed" row is one of those rendered ahead, above the visible area.
    let index = this.api.getFirstDisplayedRowIndex();
    let node = this.api.getDisplayedRowAtIndex(index);
    while (node && (node.rowTop ?? 0) + (node.rowHeight ?? 0) <= top) {
      node = this.api.getDisplayedRowAtIndex(++index);
    }
    return node?.id ?? null;
  }

  private async restoreColumnState(): Promise<void> {
    this.isRestoring = true;
    try {
      const { columnState } = await this.settingsService.load();
      if (columnState.length > 0) {
        this.api?.applyColumnState({ state: columnState, applyOrder: true });
      }
    } finally {
      this.isRestoring = false;
    }
  }

  private async persistColumnState(): Promise<void> {
    const columnState = this.api?.getColumnState();
    if (columnState) await this.settingsService.save({ columnState });
  }

  private dateOf(entry: E | undefined): Date | null {
    return entry ? new Date(entry.timestamp * 1000) : null;
  }

  private queueSave(): void {
    if (!this.isRestoring) this.saveState$.next();
  }

  protected header(key: string): Pick<ColDef<E>, 'headerName' | 'headerTooltip'> {
    const headerName = this.translateService.instant(key);
    return { headerName, headerTooltip: headerName };
  }

  // The initial* properties leave the user's own widths and columns alone when this is rebuilt.
  private buildColDefs(): ColDef<E>[] {
    // Entries of the same second keep their order.
    const byId: ColDef<E>['comparator'] = (_a, _b, nodeA, nodeB) =>
      (nodeA.data?.id ?? 0) - (nodeB.data?.id ?? 0);

    return [
      {
        colId: 'timestamp',
        valueGetter: ({ data }) => data?.timestamp,
        ...this.header(`${TEXT}.timestamp`),
        initialWidth: 170,
        initialSort: 'desc',
        cellClass: 'tabular-nums',
        filter: DatepickerRangeFilter,
        filterParams: {
          getMinDate: () => this.dateOf(this.entries().at(-1)),
          getMaxDate: () => this.dateOf(this.entries()[0]),
        } satisfies Partial<DatepickerRangeFilterParams>,
        comparator: byId,
        valueFormatter: ({ value }) => this.dateFormat.format(value),
      },
      {
        colId: 'age',
        valueGetter: ({ data }) => data?.timestamp,
        ...this.header(`${TEXT}.age`),
        initialWidth: 210,
        filter: DurationColumnFilter,
        filterValueGetter: ({ data }) =>
          data ? Math.max(0, Math.floor(Date.now() / 1000) - data.timestamp) : null,
        comparator: byId,
        valueFormatter: ({ value }) => (value ? this.timeago.format(value * 1000) : ''),
      },
      ...this.buildOwnColDefs(),
    ];
  }
}
