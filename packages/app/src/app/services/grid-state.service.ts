import { Injectable, inject } from '@angular/core';
import type { ColumnState, GridApi } from 'ag-grid-community';
import { firstValueFrom } from 'rxjs';
import { TorrentListGridSettings } from '../models/torrent-list-grid.model';
import { TorrentListGridSettingsService } from './torrent-list-grid.settings.service';

@Injectable({ providedIn: 'root' })
export class GridStateService {
  private readonly torrentListGridSettingsService = inject(TorrentListGridSettingsService);

  /** The column states read from the grid for saving. */
  private readonly ownStates = new WeakSet<object>();

  /**
   * The columns of the grid, to save. A save comes back to the grid as a change of the settings,
   * when the user may have changed the columns again: see `isOwn`.
   */
  columnState(api: GridApi): ColumnState[] {
    const state = api.getColumnState();
    this.ownStates.add(state);
    return state;
  }

  /** Whether this state came from the grid, so there is nothing in it to apply. */
  isOwn(state: TorrentListGridSettings['columnState']): boolean {
    return !!state && this.ownStates.has(state);
  }

  async restore(api: GridApi): Promise<boolean> {
    const prefs = await firstValueFrom(this.torrentListGridSettingsService.asObservable());
    if (!prefs) return false;

    const hasColumnState = Array.isArray(prefs.columnState) && prefs.columnState.length > 0;
    const hasFilterModel = !!prefs.filterModel && Object.keys(prefs.filterModel).length > 0;

    if (hasColumnState && prefs.columnState) {
      api.applyColumnState({ state: prefs.columnState as ColumnState[], applyOrder: true });
    }

    api.setFilterModel(prefs.filterModel ?? null);

    return hasColumnState || hasFilterModel;
  }

  save(api: GridApi, pinnedTopHashes: string[], pinnedBottomHashes: string[]): Promise<void> {
    return this.torrentListGridSettingsService.update((settings) => ({
      ...settings,
      columnState: this.columnState(api),
      filterModel: api.getFilterModel(),
      pinnedTopHashes,
      pinnedBottomHashes,
    }));
  }

  async resetToDefaults(api: GridApi): Promise<void> {
    await this.torrentListGridSettingsService.update((settings) => ({
      ...settings,
      columnState: null,
      filterModel: null,
      pinnedTopHashes: [],
      pinnedBottomHashes: [],
    }));
    api.setFilterModel(null);
    api.resetColumnState();
    api.setGridOption('pinnedTopRowData', []);
    api.setGridOption('pinnedBottomRowData', []);
  }
}
