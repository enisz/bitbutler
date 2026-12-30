import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import type { ColumnState } from 'ag-grid-community';
import {
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  TorrentListGridSettings,
} from '../models/torrent-list-grid.model';
import { getGridColDefs } from '../pages/main/grid/grid.lib';
import { BaseSettingsService } from './base-settings.service';
import { TorrentStoreService } from './torrent-store.service';
import { UiFormatService } from './ui-format.service';

@Injectable({ providedIn: 'root' })
export class TorrentListGridSettingsService extends BaseSettingsService<TorrentListGridSettings> {
  protected readonly SETTINGS_ID = 'TorrentListGridSettingsService';
  protected readonly DEFAULT_SETTINGS = DEFAULT_TORRENT_LIST_GRID_SETTINGS;

  private readonly uiFormatService = inject(UiFormatService);
  private readonly translateService = inject(TranslateService);
  private readonly torrentStoreService = inject(TorrentStoreService);

  private queue: Promise<unknown> = Promise.resolve();

  /**
   * Read-modify-write, one at a time, so two writers (grid state and list sort) cannot undo each
   * other. Return null from `mutate` to leave the settings alone.
   */
  update(mutate: (current: TorrentListGridSettings) => TorrentListGridSettings | null) {
    const run = this.queue.then(async () => {
      const next = mutate(await this.load());
      if (next) await this.save(next);
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  protected override normalize(settings: TorrentListGridSettings): TorrentListGridSettings {
    const normalized = { ...settings };

    normalized.columnState = this.withNote(this.withName(normalized.columnState));

    if (this.isColumnStateStrings(normalized.columnState)) {
      const allDefs = getGridColDefs(
        this.uiFormatService,
        this.translateService,
        this.torrentStoreService,
      );
      const visibleIds = normalized.columnState as string[];
      const defsMap = new Map(allDefs.map((d) => [d.colId!, d]));
      const currentState: ColumnState[] = [];

      visibleIds.forEach((id) => {
        const def = defsMap.get(id);
        if (def) {
          currentState.push({
            colId: def.colId!,
            hide: false,
            width: typeof def.width === 'number' ? def.width : undefined,
            flex: def.flex ?? (typeof def.width === 'number' ? undefined : 1),
            sort: def.sort === 'asc' || def.sort === 'desc' ? def.sort : null,
            pinned: def.pinned ?? null,
          });
          defsMap.delete(id);
        }
      });

      defsMap.forEach((def) => {
        currentState.push({
          colId: def.colId!,
          hide: true,
          width: typeof def.width === 'number' ? def.width : undefined,
          flex: def.flex ?? (typeof def.width === 'number' ? undefined : 1),
          sort: def.sort === 'asc' || def.sort === 'desc' ? def.sort : null,
          pinned: def.pinned ?? null,
        });
      });

      normalized.columnState = currentState;
    }

    return normalized;
  }

  /** The name is always visible; one hidden by an older version comes back as the first column. */
  private withName(
    state: TorrentListGridSettings['columnState'],
  ): TorrentListGridSettings['columnState'] {
    if (!Array.isArray(state) || state.length === 0) return state;
    if (this.isColumnStateStrings(state)) {
      return state.includes('name') ? state : ['name', ...state];
    }

    const columns = state as ColumnState[];
    const name = columns.find((column) => column.colId === 'name');
    if (!name?.hide) return state;
    return [{ ...name, hide: false }, ...columns.filter((column) => column !== name)];
  }

  /** Columns saved before the notes had one get it next to the name. */
  private withNote(
    state: TorrentListGridSettings['columnState'],
  ): TorrentListGridSettings['columnState'] {
    if (!Array.isArray(state) || state.length === 0) return state;
    if (this.isColumnStateStrings(state)) {
      return state.includes('note')
        ? state
        : state.flatMap((id) => (id === 'name' ? [id, 'note'] : [id]));
    }
    const columns = state as ColumnState[];
    if (columns.some((column) => column.colId === 'note')) return state;
    return columns.flatMap((column) =>
      column.colId === 'name' ? [column, { colId: 'note', hide: false }] : [column],
    );
  }

  private isColumnStateStrings(state: TorrentListGridSettings['columnState']): state is string[] {
    if (!Array.isArray(state) || state.length === 0) {
      return false;
    }
    return typeof state[0] === 'string';
  }
}
