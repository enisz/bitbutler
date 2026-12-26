import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FaIconComponent, FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faArrowsDownToLine,
  faArrowsUpToLine,
  faGripVertical,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
  NgLabelTemplateDirective,
  NgOptionTemplateDirective,
  NgSelectComponent,
} from '@ng-select/ng-select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type ColDef, type ColumnState } from 'ag-grid-community';
import { take, tap } from 'rxjs';
import { BbPopover } from '../../../components/bb-popover/bb-popover';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { BbRadio } from '../../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../../components/form-controls/bb-radio-group/bb-radio-group';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbOptionText } from '../../../directives/bb-option-text';
import { BbTooltip } from '../../../directives/bb-tooltip';
import {
  CARD_SORT_KEYS,
  CardSortKey,
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  RowDoubleClickAction,
  TorrentListGridSettings,
  TorrentListView,
} from '../../../models/torrent-list-grid.model';
import { getGridColDefs } from '../../../pages/main/grid/grid.lib';
import { PlatformService } from '../../../services/platform.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { UiFormatService } from '../../../services/ui-format.service';
import { AutoSave, createAutoSave } from '../../../utils/auto-save';
import { injectSaveErrorToast } from '../../../utils/save-error-toast';
import { SettingsStateService } from '../settings-state.service';
import { SettingsTabComponent } from '../settings.interface';

export interface NgSelectColumnItem {
  value: string;
  label: string;
}

type ColumnAction = 'move-to-top' | 'move-up' | 'move-down' | 'move-to-bottom' | 'remove';

const FOCUS_FALLBACKS: Record<ColumnAction, ColumnAction[]> = {
  'move-up': ['move-up', 'move-down', 'move-to-bottom', 'move-to-top'],
  'move-to-top': ['move-down', 'move-to-bottom', 'move-up', 'move-to-top'],
  'move-down': ['move-down', 'move-up', 'move-to-top', 'move-to-bottom'],
  'move-to-bottom': ['move-up', 'move-to-top', 'move-down', 'move-to-bottom'],
  remove: ['remove', 'move-down', 'move-up'],
};

@Component({
  selector: 'app-torrent-list-grid',
  standalone: true,
  imports: [
    BbRadio,
    BbRadioGroup,
    BbSwitch,
    BbOptionText,
    BbSectionCard,
    BbSpinner,
    ReactiveFormsModule,
    NgSelectComponent,
    NgLabelTemplateDirective,
    NgOptionTemplateDirective,
    DragDropModule,
    FaIconComponent,
    BbPopover,
    FontAwesomeModule,
    TranslatePipe,
    BbTooltip,
  ],
  templateUrl: './torrent-list-grid.html',
  styleUrl: './torrent-list-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentListGrid implements SettingsTabComponent {
  private readonly torrentListGridSettingsService = inject(TorrentListGridSettingsService);
  private readonly uiFormatService = inject(UiFormatService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translateService = inject(TranslateService);
  private readonly stateService = inject(SettingsStateService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  faTriangleExclamation = faTriangleExclamation;

  // A phone always shows cards, so there is nothing to choose.
  protected readonly isPhone = inject(PlatformService).isPhone;
  protected readonly isTouch = inject(PlatformService).isTouch;
  private readonly view = signal<TorrentListView>('grid');
  // Columns, pagination, row animation and inline editing only exist in the grid.
  protected readonly gridShown = computed(() => !this.isPhone() && this.view() === 'grid');

  public settings$ = this.torrentListGridSettingsService.asObservable().pipe(
    take(1),
    tap((settings: TorrentListGridSettings) => {
      const allDefs = getGridColDefs(
        this.uiFormatService,
        this.translateService,
        this.torrentStoreService,
      );
      this.initializeForm(settings, allDefs);
      this.loaded.set(true);
    }),
  );

  public torrentListGridForm = new FormGroup({
    view: new FormControl<TorrentListView>('grid'),
    columns: new FormControl<string[]>([]),
    pagination: new FormControl(false),
    animateRows: new FormControl(false),
    compactRows: new FormControl(false),
    pausePollingOnModal: new FormControl(false),
    rowDoubleClickAction: new FormControl<RowDoubleClickAction>('DETAILS'),
  });

  /**
   * The list sort, shared by the cards and the grid. It is kept between sessions, so what is
   * chosen here is the sort the cards open with. Saved on its own, outside the options form.
   */
  public readonly sortForm = new FormGroup({
    key: new FormControl<CardSortKey>('added_on', { nonNullable: true }),
    desc: new FormControl(true, { nonNullable: true }),
  });
  protected readonly sortKeys = [...CARD_SORT_KEYS];
  private readonly listState = inject(TorrentListStateService);

  public columns = signal<NgSelectColumnItem[]>([]);
  public orderedColumns = signal<NgSelectColumnItem[]>([]);
  public faGripVertical = faGripVertical;
  public faArrowsUpToLine = faArrowsUpToLine;
  public faArrowUp = faArrowUp;
  public faArrowDown = faArrowDown;
  public faArrowsDownToLine = faArrowsDownToLine;
  public faXmark = faXmark;
  public loaded = signal(false);
  private readonly autoSave: AutoSave;

  constructor() {
    const allDefs: ColDef[] = getGridColDefs(
      this.uiFormatService,
      this.translateService,
      this.torrentStoreService,
    );
    this.columns.set(
      allDefs
        .map((c) => ({ value: c.colId!, label: c.headerName ?? c.colId! }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    );

    this.stateService.registerPaneActions('torrent-list', {
      restoreDefaults: () => this.restoreDefaults(),
    });

    this.torrentListGridForm
      .get('columns')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((selectedColIds) => {
        const current = this.orderedColumns();
        const ids = selectedColIds || [];
        const updated = current.filter((c) => ids.includes(c.value));
        ids.forEach((id) => {
          if (!updated.find((u) => u.value === id)) {
            const col = this.columns().find((c) => c.value === id);
            if (col) updated.push(col);
          }
        });
        this.orderedColumns.set(updated);
      });

    this.torrentListGridForm.controls.view.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((view) => this.view.set(view ?? 'grid'));

    const showSortError = injectSaveErrorToast();
    this.sortForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.listState.applySort(this.sortForm.getRawValue()).catch(showSortError);
    });

    // After the columns subscription, so the order is settled before it is read.
    this.autoSave = createAutoSave({
      form: this.torrentListGridForm,
      toPayload: (raw) => ({
        ...raw,
        columns: this.orderedColumns().map((c) => c.value),
      }),
      save: () => this.save(),
      onError: this.revertingOnError(),
    });

    this.torrentListGridSettingsService
      .asObservable()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((settings) => {
        this.initializeForm(settings, allDefs);
        this.loaded.set(true);
      });
  }

  private initializeForm(settings: TorrentListGridSettings, allDefs: ColDef[]) {
    const currentState = (settings.columnState || []) as ColumnState[];

    const visibleColIds = currentState.filter((c) => !c.hide).map((c) => c.colId!);
    this.torrentListGridForm.patchValue(
      {
        view: settings.view ?? 'grid',
        columns: visibleColIds,
        pagination: settings.pagination,
        animateRows: settings.animateRows,
        compactRows: settings.compactRows ?? false,
        pausePollingOnModal: settings.pausePollingOnModal ?? false,
        rowDoubleClickAction: settings.rowDoubleClickAction,
      },
      { emitEvent: false },
    );

    this.sortForm.setValue(settings.listSort ?? DEFAULT_TORRENT_LIST_GRID_SETTINGS.listSort, {
      emitEvent: false,
    });
    this.view.set(settings.view ?? 'grid');
    this.orderedColumns.set(
      currentState
        .filter((c) => !c.hide)
        .map((c) => ({
          value: c.colId!,
          label: allDefs.find((d) => d.colId === c.colId)?.headerName ?? c.colId!,
        })),
    );
    this.autoSave.reset();
  }

  public drop(event: CdkDragDrop<NgSelectColumnItem[]>): void {
    const columns = [...this.orderedColumns()];
    moveItemInArray(columns, event.previousIndex, event.currentIndex);
    this.setOrder(columns);
  }

  public moveUp(index: number): void {
    const columns = [...this.orderedColumns()];
    if (index <= 0 || index >= columns.length) return;
    [columns[index - 1], columns[index]] = [columns[index], columns[index - 1]];
    this.setOrder(columns);
    this.retainActionFocus('move-up', columns[index - 1].value);
  }

  public moveDown(index: number): void {
    const columns = [...this.orderedColumns()];
    if (index < 0 || index >= columns.length - 1) return;
    [columns[index], columns[index + 1]] = [columns[index + 1], columns[index]];
    this.setOrder(columns);
    this.retainActionFocus('move-down', columns[index + 1].value);
  }

  public moveToTop(index: number): void {
    const columns = [...this.orderedColumns()];
    if (index <= 0 || index >= columns.length) return;
    const [moved] = columns.splice(index, 1);
    columns.unshift(moved);
    this.setOrder(columns);
    this.retainActionFocus('move-to-top', moved.value);
  }

  public moveToBottom(index: number): void {
    const columns = [...this.orderedColumns()];
    if (index < 0 || index >= columns.length - 1) return;
    const [moved] = columns.splice(index, 1);
    columns.push(moved);
    this.setOrder(columns);
    this.retainActionFocus('move-to-bottom', moved.value);
  }

  public remove(colId: string): void {
    const ordered = this.orderedColumns();
    const removedIndex = ordered.findIndex((c) => c.value === colId);
    const neighborColId = ordered[removedIndex + 1]?.value ?? ordered[removedIndex - 1]?.value;

    const columnsControl = this.torrentListGridForm.controls.columns;
    const currentIds = columnsControl.value ?? [];
    columnsControl.setValue(currentIds.filter((id) => id !== colId));

    this.retainActionFocus('remove', neighborColId);
  }

  // Fills the whole pane with the defaults, columns and options alike, and saves them.
  public restoreDefaults(): void {
    const defaults = DEFAULT_TORRENT_LIST_GRID_SETTINGS;
    const defaultColumnIds = (defaults.columnState ?? []) as string[];
    const lookup = new Map(this.columns().map((c) => [c.value, c]));
    const defaultOrdered = defaultColumnIds
      .map((id) => lookup.get(id))
      .filter((c): c is NgSelectColumnItem => !!c);

    this.orderedColumns.set(defaultOrdered);
    this.torrentListGridForm.patchValue({
      view: defaults.view,
      columns: defaultOrdered.map((c) => c.value),
      pagination: defaults.pagination ?? false,
      animateRows: defaults.animateRows ?? false,
      compactRows: defaults.compactRows ?? false,
      pausePollingOnModal: defaults.pausePollingOnModal ?? false,
      rowDoubleClickAction: defaults.rowDoubleClickAction,
    });
    this.sortForm.setValue(defaults.listSort);
  }

  /**
   * Angular's @for reorders/removes the underlying DOM nodes on every move
   * or delete, which drops browser focus to <body> regardless of whether
   * the clicked button became disabled. Once the affected row settles at
   * its new position, refocus the same action there, falling back to a
   * related one only if that exact action is now disabled - so focus never
   * jumps to an action the user didn't ask for.
   */
  private retainActionFocus(action: ColumnAction, colId: string | undefined): void {
    if (!colId) return;
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;

      const rows = this.elementRef.nativeElement.querySelectorAll<HTMLElement>('.column-drag-item');
      const row = Array.from(rows).find((r) => r.dataset['colId'] === colId);
      if (!row) return;

      for (const candidate of FOCUS_FALLBACKS[action]) {
        const button = row.querySelector<HTMLButtonElement>(
          `[data-action="${candidate}"]:not(:disabled)`,
        );
        if (button) {
          button.focus();
          return;
        }
      }
    });
  }

  // The failed save has already put the form back; the column list follows it.
  private revertingOnError(): (error: unknown) => void {
    const showError = injectSaveErrorToast();
    return (error) => {
      const ids = this.torrentListGridForm.controls.columns.value ?? [];
      this.orderedColumns.set(
        ids
          .map((id) => this.columns().find((c) => c.value === id))
          .filter((c): c is NgSelectColumnItem => !!c),
      );
      this.view.set(this.torrentListGridForm.controls.view.value ?? 'grid');
      showError(error);
    };
  }

  // Reordering goes through the columns control, so it is saved like any other change.
  private setOrder(columns: NgSelectColumnItem[]): void {
    this.orderedColumns.set(columns);
    this.torrentListGridForm.controls.columns.setValue(columns.map((c) => c.value));
  }

  private async save(): Promise<void> {
    await this.torrentListGridSettingsService.update((settings) => this.merge(settings));
  }

  private merge(settings: TorrentListGridSettings): TorrentListGridSettings {
    const formValue = this.torrentListGridForm.getRawValue();
    const allDefs = getGridColDefs(
      this.uiFormatService,
      this.translateService,
      this.torrentStoreService,
    );

    const resolvedColumnState = (settings.columnState || []) as ColumnState[];
    const existingStateMap = new Map(resolvedColumnState.map((c) => [c.colId!, c]));
    const defsMap = new Map(allDefs.map((d) => [d.colId, d]));

    const orderedVisible = this.orderedColumns();
    const visibleIds = new Set(orderedVisible.map((c) => c.value));

    const newColumnState: ColumnState[] = orderedVisible.map((col) => {
      const existing = existingStateMap.get(col.value);
      const def = defsMap.get(col.value);
      return {
        colId: col.value,
        hide: false,
        width: existing?.width ?? (typeof def?.width === 'number' ? def.width : undefined),
        flex: existing?.flex ?? def?.flex ?? (typeof def?.width === 'number' ? undefined : 1),
        sort: existing?.sort ?? null,
        pinned: existing?.pinned ?? null,
      };
    });

    allDefs.forEach((def) => {
      if (!visibleIds.has(def.colId!)) {
        const existing = existingStateMap.get(def.colId!);
        newColumnState.push({
          colId: def.colId!,
          hide: true,
          width: existing?.width ?? (typeof def.width === 'number' ? def.width : undefined),
          flex: existing?.flex ?? def.flex ?? (typeof def.width === 'number' ? undefined : 1),
          sort: existing?.sort ?? null,
          pinned: existing?.pinned ?? null,
        });
      }
    });

    return {
      ...settings,
      view: formValue.view ?? settings.view,
      pagination: formValue.pagination ?? settings.pagination,
      animateRows: formValue.animateRows ?? settings.animateRows,
      compactRows: formValue.compactRows ?? settings.compactRows,
      pausePollingOnModal: formValue.pausePollingOnModal ?? settings.pausePollingOnModal,
      rowDoubleClickAction: formValue.rowDoubleClickAction ?? settings.rowDoubleClickAction,
      columnState: newColumnState,
    };
  }
}
