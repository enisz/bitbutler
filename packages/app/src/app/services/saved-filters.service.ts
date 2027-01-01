import { Injectable, computed, inject } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import { SavedFilter, SavedFilterContent, SavedFilters } from '../models/saved-filter.model';
import { LIST_GROUPS } from '../models/torrent-list-grid.model';
import { Torrent, TorrentState } from '../models/torrent.model';
import { FilterService, GridExternalFilterParams, hasExternalFilter } from './filter.service';
import { ServerDataService } from './server-data.service';
import { STATUS_GROUPS, SidebarFiltersService, StatusKey } from './sidebar-filters.service';
import { TorrentListStateService, isCardSortKey } from './torrent-list-state.service';

const LISTS = ['statusKeys', 'trackers', 'savePaths', 'categories', 'tags'] as const;

/** The filters the user saved under a name for the current server. */
@Injectable({ providedIn: 'root' })
export class SavedFiltersService extends ServerDataService<readonly SavedFilter[]> {
  protected readonly SERVICE = 'SavedFiltersService';

  private readonly filterService = inject(FilterService);
  private readonly sidebarFilters = inject(SidebarFiltersService);
  private readonly listState = inject(TorrentListStateService);

  public readonly filters = computed(() => this.data() ?? []);

  /** What saving now would save. */
  public readonly current = computed<SavedFilterContent>(() => {
    const filters = this.filterService.external();
    return {
      search: filters.search,
      statusKeys: [...this.sidebarFilters.statusKeys()],
      trackers: [...filters.trackers],
      savePaths: [...filters.savePaths],
      categories: [...filters.categories],
      tags: [...filters.tags],
      special: filters.special ?? null,
      added: filters.added ?? null,
      sort: this.listState.shownSort(),
      group: this.listState.group(),
    };
  });

  /** The saved filter with the current content. The filters of the columns are not part of it. */
  private readonly sameId = computed<string | null>(() => {
    const current = this.current();
    const cards = this.listState.view() === 'cards';
    return this.filters().find(({ content }) => isSame(content, current, cards))?.id ?? null;
  });

  /** Whether the list differs from all torrents. */
  private readonly changed = computed(
    () => hasExternalFilter(this.filterService.external()) || this.listState.group() !== null,
  );

  /** Whether the list differs from all torrents and from every saved filter. */
  public readonly canSave = computed(() => this.changed() && this.sameId() === null);

  /** The saved filter that the list shows, if it is exactly that. */
  public readonly activeId = computed<string | null>(() =>
    Object.keys(this.filterService.columns()).length > 0 ? null : this.sameId(),
  );

  /** All torrents are shown. */
  public readonly allActive = computed(
    () => !this.changed() && Object.keys(this.filterService.columns()).length === 0,
  );

  public readonly counts = computed<ReadonlyMap<string, number>>(
    () =>
      new Map(
        this.filters().map(({ id, content }) => [
          id,
          this.filterService.matching(toParams(content)).length,
        ]),
      ),
  );

  /** The torrents that the filter would show now. */
  public torrents({ content }: SavedFilter): Torrent[] {
    return this.filterService.matching(toParams(content));
  }

  public nameTaken(name: string, exceptId?: string): boolean {
    const wanted = name.trim().toLowerCase();
    return this.filters().some((f) => f.id !== exceptId && f.name.toLowerCase() === wanted);
  }

  public save(name: string, content: SavedFilterContent, serverId?: string | null): Promise<void> {
    const filter = { id: crypto.randomUUID(), name: name.trim(), updatedAt: Date.now(), content };
    return this.change((filters) => [...filters, filter], serverId);
  }

  /** Replaces what the filter contains with what the list shows now. */
  public update(id: string): Promise<void> {
    const content = this.current();
    return this.patch(id, { content });
  }

  public rename(id: string, name: string, serverId?: string | null): Promise<void> {
    return this.patch(id, { name: name.trim() }, serverId);
  }

  public remove(ids: Iterable<string>, serverId?: string | null): Promise<void> {
    const gone = new Set(ids);
    return this.change((filters) => filters.filter(({ id }) => !gone.has(id)), serverId);
  }

  /** Puts a filter to another place in the row. */
  public move(id: string, to: number): Promise<void> {
    return this.change((filters) => {
      const filter = filters.find((f) => f.id === id);
      if (!filter) return null;
      const next = filters.filter((f) => f !== filter);
      next.splice(to, 0, filter);
      return next;
    });
  }

  public apply(id: string): void {
    const filter = this.filters().find((f) => f.id === id);
    if (!filter) return;
    this.sidebarFilters.apply(filter.content);
    void this.listState.applySortAndGroup(filter.content.sort, filter.content.group);
  }

  /** Shows all torrents, not grouped. The sort stays. */
  public applyAll(): void {
    this.sidebarFilters.clearAll();
    if (this.listState.group()) void this.listState.setGroup(null);
  }

  protected parse(stored: unknown): readonly SavedFilter[] {
    const filters = (stored as Partial<SavedFilters> | null)?.filters;
    if (!Array.isArray(filters)) return [];
    return filters
      .filter((f) => typeof f?.id === 'string' && typeof f.name === 'string' && !!f.content)
      .map((f) => ({ ...f, content: normalized(f.content) }));
  }

  protected serialize(filters: readonly SavedFilter[]): SavedFilters {
    return { filters: [...filters] };
  }

  /** The order of the server stays; what only this device has goes to the end. */
  protected merge(
    local: readonly SavedFilter[],
    remote: readonly SavedFilter[],
  ): readonly SavedFilter[] {
    const byId = new Map(remote.map((filter) => [filter.id, filter]));
    for (const filter of local) {
      const other = byId.get(filter.id);
      if (!other || filter.updatedAt > other.updatedAt) byId.set(filter.id, filter);
    }
    return [...byId.values()];
  }

  /** One entry, for the order belongs to it. */
  public toEntries(filters: readonly SavedFilter[]): QbClientData {
    return filters.length > 0 ? { filters } : {};
  }

  protected fromEntries(entries: QbClientData): readonly SavedFilter[] {
    return this.parse({ filters: entries['filters'] });
  }

  private patch(id: string, change: Partial<SavedFilter>, serverId?: string | null): Promise<void> {
    return this.change(
      (filters) =>
        filters.map((f) => (f.id === id ? { ...f, ...change, updatedAt: Date.now() } : f)),
      serverId,
    );
  }
}

/** Fills in what another version, or a file changed by hand, left out. */
function normalized(content: Partial<SavedFilterContent>): SavedFilterContent {
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  return {
    search: content.search ?? '',
    statusKeys: list(content.statusKeys).filter((key) => key in STATUS_GROUPS),
    trackers: list(content.trackers),
    savePaths: list(content.savePaths),
    categories: list(content.categories),
    tags: list(content.tags),
    special: content.special ?? null,
    added: content.added ?? null,
    sort: content.sort ?? { key: 'added_on', desc: true },
    group: LIST_GROUPS.find((group) => group === content.group) ?? null,
  };
}

function toParams(content: SavedFilterContent): GridExternalFilterParams {
  return {
    search: content.search,
    states: new Set<TorrentState>(
      content.statusKeys.flatMap((key) => STATUS_GROUPS[key as StatusKey]),
    ),
    trackers: new Set(content.trackers),
    savePaths: new Set(content.savePaths),
    categories: new Set(content.categories),
    tags: new Set(content.tags),
    special: content.special,
    added: content.added,
  };
}

/** `cards`: they ignore a sort that only the grid has. */
function isSame(a: SavedFilterContent, b: SavedFilterContent, cards: boolean): boolean {
  const sameSort =
    (a.sort.key === b.sort.key && a.sort.desc === b.sort.desc) ||
    (cards && !isCardSortKey(a.sort.key));
  return (
    sameSort &&
    a.search === b.search &&
    a.special === b.special &&
    a.added === b.added &&
    a.group === b.group &&
    LISTS.every(
      (list) => a[list].length === b[list].length && a[list].every((key) => b[list].includes(key)),
    )
  );
}
