import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ColumnState, GridApi, GridOptions } from 'ag-grid-community';
import { Subject, debounceTime } from 'rxjs';
import { GridContextMenuService } from '../pages/main/grid/context-menu/grid-context-menu.service';
import { openHeaderMenu } from '../pages/main/grid/context-menu/open-header-menu';
import { ContextMenuService } from '../services/context-menu.service';

const SAVE_DELAY_MS = 500;

interface ColumnSettingsStore {
  load(): Promise<{ columnState: ColumnState[] }>;
  save(settings: { columnState: ColumnState[] }): Promise<void>;
}

/**
 * The columns of a grid that the user can arrange: the menu of the header, and saving and
 * restoring the arrangement. Create it in an injection context, spread `options` into the
 * options of the grid and call `restore()` when the grid is ready.
 */
export class GridColumns<T> {
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridContextMenuService = inject(GridContextMenuService);
  private readonly changed$ = new Subject<void>();
  private api: GridApi<T> | null = null;
  private paused = false;

  private readonly queueSave = (): void => {
    if (!this.paused) this.changed$.next();
  };

  public readonly options: GridOptions<T> = {
    onColumnResized: ({ finished }) => {
      if (finished) this.queueSave();
    },
    onColumnMoved: this.queueSave,
    onColumnPinned: this.queueSave,
    onColumnVisible: this.queueSave,
    onSortChanged: this.queueSave,
    onColumnHeaderContextMenu: (event) =>
      openHeaderMenu(this.contextMenuService, this.gridContextMenuService, event),
  };

  constructor(
    private readonly store: ColumnSettingsStore,
    /** Changes the state before it is saved. */
    private readonly toSaved: (state: ColumnState[]) => ColumnState[] = (state) => state,
  ) {
    this.changed$
      .pipe(debounceTime(SAVE_DELAY_MS), takeUntilDestroyed())
      .subscribe(() => void this.save());
    inject(DestroyRef).onDestroy(() => (this.api = null));
  }

  /** Applies the saved columns, and returns them. */
  public async restore(api: GridApi<T>): Promise<ColumnState[]> {
    this.api = api;
    this.paused = true;
    try {
      const { columnState } = await this.store.load();
      // The grid may be gone by now.
      if (this.api && columnState.length > 0) {
        api.applyColumnState({ state: columnState, applyOrder: true });
      }
      return columnState;
    } finally {
      this.paused = false;
    }
  }

  /** Changes columns on behalf of the app, not of the user. */
  public withoutSaving(change: () => void): void {
    this.paused = true;
    try {
      change();
    } finally {
      this.paused = false;
    }
  }

  private async save(): Promise<void> {
    if (!this.api) return;
    await this.store.save({ columnState: this.toSaved(this.api.getColumnState()) });
  }
}
