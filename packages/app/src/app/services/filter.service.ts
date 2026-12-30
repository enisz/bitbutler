import { Injectable, computed, inject, signal } from '@angular/core';
import type { FilterModel } from 'ag-grid-community';
import { Torrent, TorrentState } from '../models/torrent.model';
import { getTrackers, normalizeTracker } from '../pages/main/tracker.utils';
import { MinuteClockService } from './minute-clock.service';
import { TorrentNotesService } from './torrent-notes.service';
import { TorrentStatsService } from './torrent-stats.service';
import { TorrentStoreService } from './torrent-store.service';

/** Filters without a place in the sidebar; the overview sets them. */
export type SpecialFilter = 'stuck' | 'idle';

/** When a torrent was added: since midnight, or in the last days counted from now. */
export const ADDED_FILTERS = ['today', '7d', '30d'] as const;
export type AddedFilter = (typeof ADDED_FILTERS)[number];

export type GridExternalFilterParams = {
  search: string;
  states: Set<TorrentState>;
  trackers: Set<string>;
  savePaths: Set<string>;
  categories: Set<string>;
  tags: Set<string>;
  special?: SpecialFilter | null;
  added?: AddedFilter | null;
  /** The torrents `special` lets through. */
  specialHashes?: ReadonlySet<string> | null;
  /** The torrents whose note contains `search`. */
  noteHashes?: ReadonlySet<string> | null;
  /** The time `added` starts at, in seconds. */
  addedSince?: number | null;
};

export type GridFilterState = {
  external: GridExternalFilterParams;
  columns: FilterModel;
};

export const GRID_FILTER_INITIAL: GridFilterState = {
  external: {
    search: '',
    states: new Set<TorrentState>(),
    trackers: new Set<string>(),
    savePaths: new Set<string>(),
    categories: new Set<string>(),
    tags: new Set<string>(),
  },
  columns: {},
};

const NO_HASHES: ReadonlySet<string> = new Set();

function shallowEqualSets<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

function shallowEqualExternal(a: GridExternalFilterParams, b: GridExternalFilterParams): boolean {
  return (
    a.search === b.search &&
    shallowEqualSets(a.states, b.states) &&
    shallowEqualSets(a.trackers, b.trackers) &&
    shallowEqualSets(a.savePaths, b.savePaths) &&
    shallowEqualSets(a.categories, b.categories) &&
    shallowEqualSets(a.tags, b.tags) &&
    (a.special ?? null) === (b.special ?? null) &&
    (a.added ?? null) === (b.added ?? null) &&
    (a.addedSince ?? null) === (b.addedSince ?? null) &&
    shallowEqualSets(a.specialHashes ?? NO_HASHES, b.specialHashes ?? NO_HASHES) &&
    shallowEqualSets(a.noteHashes ?? NO_HASHES, b.noteHashes ?? NO_HASHES)
  );
}

function shallowEqualFilterModel(a: FilterModel, b: FilterModel): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

/** Whether anything is filtered at all, column filters aside. */
export function hasExternalFilter(f: GridExternalFilterParams): boolean {
  return (
    f.search.trim() !== '' ||
    !!f.special ||
    !!f.added ||
    f.states.size > 0 ||
    f.trackers.size > 0 ||
    f.savePaths.size > 0 ||
    f.categories.size > 0 ||
    f.tags.size > 0
  );
}

/** The start of an `AddedFilter`, in seconds as qBittorrent counts. */
export function addedSince(added: AddedFilter, nowMs: number): number {
  if (added === 'today') return new Date(nowMs).setHours(0, 0, 0, 0) / 1000;
  return nowMs / 1000 - (added === '7d' ? 7 : 30) * 24 * 60 * 60;
}

/** Whether a torrent passes the sidebar and search filters; the grid and the cards share it. */
export function matchesExternalFilters(t: Torrent, f: GridExternalFilterParams): boolean {
  if (f.specialHashes && !f.specialHashes.has(t.hash)) return false;

  if (f.addedSince != null && !(t.added_on >= f.addedSince)) return false;

  if (f.states.size > 0 && !f.states.has(t.state)) return false;

  if (f.trackers.size > 0) {
    const trackers = getTrackers(t);
    const keys = trackers.length ? trackers : [null];
    if (!keys.some((tracker) => f.trackers.has(normalizeTracker(tracker)))) return false;
  }

  if (f.savePaths.size > 0 && !f.savePaths.has((t.save_path ?? '').trim() || '(none)')) {
    return false;
  }

  if (f.categories.size > 0 && !f.categories.has((t.category ?? '').trim())) return false;

  if (f.tags.size > 0 && !(t.tags ?? '').split(',').some((tag) => f.tags.has(tag.trim()))) {
    return false;
  }

  const query = f.search.trim().toLowerCase();
  if (!query) return true;
  return (t.name ?? '').toLowerCase().includes(query) || !!f.noteHashes?.has(t.hash);
}

@Injectable({ providedIn: 'root' })
export class FilterService {
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly stats = inject(TorrentStatsService);
  private readonly notes = inject(TorrentNotesService);
  private readonly clock = inject(MinuteClockService);

  private readonly _external = signal<GridExternalFilterParams>(GRID_FILTER_INITIAL.external, {
    equal: shallowEqualExternal,
  });
  private readonly _columns = signal<FilterModel>(GRID_FILTER_INITIAL.columns, {
    equal: shallowEqualFilterModel,
  });

  // Whether a torrent is idle depends on the others with the same files, so the matching ones are
  // looked up once per change and not for each row.
  private readonly stuckHashes = computed<ReadonlySet<string>>(
    () => new Set(this.stats.stuck().map((t) => t.hash)),
  );
  private readonly idleHashes = computed<ReadonlySet<string>>(
    () => new Set(this.stats.idle().flatMap((group) => group.map((t) => t.hash))),
  );

  readonly external = computed(() => this.resolve(this._external()), {
    equal: shallowEqualExternal,
  });
  readonly columns = this._columns.asReadonly();

  readonly filtered = computed<Torrent[]>(() => {
    const params = this.external();
    const all = this.torrentStore.torrentsArray();
    if (!hasExternalFilter(params)) return all;
    return all.filter((t) => matchesExternalFilters(t, params));
  });

  /** The number of torrents these filters would show. */
  public count(params: GridExternalFilterParams): number {
    const resolved = this.resolve(params);
    let count = 0;
    for (const torrent of this.torrentStore.torrentsArray()) {
      if (matchesExternalFilters(torrent, resolved)) count++;
    }
    return count;
  }

  /** Adds what the filters mean right now. */
  private resolve(params: GridExternalFilterParams): GridExternalFilterParams {
    const { special, added } = params;
    return {
      ...params,
      specialHashes:
        special === 'stuck' ? this.stuckHashes() : special === 'idle' ? this.idleHashes() : null,
      noteHashes: this.notesWith(params.search.trim().toLowerCase()),
      addedSince: added ? addedSince(added, this.clock.now()) : null,
    };
  }

  private notesWith(query: string): ReadonlySet<string> | null {
    if (!query) return null;
    const matching = [...this.notes.notes()].filter(([, { text }]) =>
      text.toLowerCase().includes(query),
    );
    return matching.length > 0 ? new Set(matching.map(([hash]) => hash)) : null;
  }

  public get snapshot(): GridFilterState {
    return { external: this.external(), columns: this._columns() };
  }

  public get activeStates(): ReadonlySet<TorrentState> {
    return this._external().states;
  }

  public setSearch(search: string): void {
    const value = (search ?? '').trim();
    this._external.update((prev) => ({ ...prev, search: value }));
  }

  public clearSearch(): void {
    this.setSearch('');
  }

  public setStates(states: Iterable<TorrentState>): void {
    this._external.update((prev) => ({ ...prev, states: new Set<TorrentState>(states) }));
  }

  public clearStates(): void {
    this.setStates([]);
  }

  public setTrackers(trackers: Iterable<string>): void {
    const next = new Set<string>(Array.from(trackers, (t) => (t ?? '').trim()).filter(Boolean));
    this._external.update((prev) => ({ ...prev, trackers: next }));
  }

  public clearTrackers(): void {
    this.setTrackers([]);
  }

  public setSavePaths(paths: Iterable<string>): void {
    const next = new Set<string>(Array.from(paths, (p) => (p ?? '').trim()).filter(Boolean));
    this._external.update((prev) => ({ ...prev, savePaths: next }));
  }

  public clearSavePaths(): void {
    this.setSavePaths([]);
  }

  public setCategories(categories: Iterable<string>): void {
    const next = new Set<string>(Array.from(categories, (c) => (c ?? '').trim()).filter(Boolean));
    this._external.update((prev) => ({ ...prev, categories: next }));
  }

  public clearCategories(): void {
    this.setCategories([]);
  }

  public setTags(tags: Iterable<string>): void {
    const next = new Set<string>(Array.from(tags, (t) => (t ?? '').trim()).filter(Boolean));
    this._external.update((prev) => ({ ...prev, tags: next }));
  }

  public clearTags(): void {
    this.setTags([]);
  }

  public setSpecial(special: SpecialFilter | null): void {
    this._external.update((prev) => ({ ...prev, special }));
  }

  public setAdded(added: AddedFilter | null): void {
    this._external.update((prev) => ({ ...prev, added }));
  }

  public setColumnModel(model: FilterModel): void {
    this._columns.set(model ?? {});
  }

  public setColumnFilter(colId: string, filter: unknown): void {
    const id = (colId ?? '').trim();
    if (!id) return;
    this._columns.update((prev) => {
      const next: FilterModel = { ...(prev ?? {}) };
      if (filter == null) delete next[id];
      else next[id] = filter;
      return next;
    });
  }

  public clearAllColumnFilters(): void {
    this._columns.set({});
  }

  public resetAll(): void {
    this._external.set({
      search: '',
      states: new Set<TorrentState>(),
      trackers: new Set<string>(),
      savePaths: new Set<string>(),
      categories: new Set<string>(),
      tags: new Set<string>(),
      special: null,
      added: null,
    });
    this._columns.set({});
  }
}
