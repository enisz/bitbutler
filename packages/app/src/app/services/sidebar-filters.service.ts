import { Injectable, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { SavedFilterContent } from '../models/saved-filter.model';
import { DEFAULT_SIDEBAR_SETTINGS, SidebarActiveFilters } from '../models/sidebar-settings.model';
import { TorrentState } from '../models/torrent.model';
import { ADDED_FILTERS, AddedFilter, FilterService, SpecialFilter } from './filter.service';
import { SidebarSettingsService } from './sidebar-settings.service';

export type StatusKey =
  'all' | 'downloading' | 'completed' | 'active' | 'inactive' | 'stopped' | 'checking' | 'errored';

export const STATUS_GROUPS: Record<StatusKey, TorrentState[]> = {
  all: [],
  downloading: ['downloading', 'forcedDL', 'queuedDL', 'metaDL', 'stalledDL'],
  completed: [
    'uploading',
    'pausedUP',
    'stoppedUP',
    'queuedUP',
    'stalledUP',
    'checkingUP',
    'forcedUP',
  ],
  active: ['downloading', 'uploading', 'forcedDL', 'forcedUP', 'metaDL', 'moving', 'allocating'],
  inactive: ['queuedDL', 'queuedUP', 'stalledDL', 'stalledUP'],
  stopped: ['pausedDL', 'pausedUP', 'stoppedDL', 'stoppedUP'],
  checking: ['checkingDL', 'checkingUP', 'checkingResumeData'],
  errored: ['error', 'missingFiles'],
};

/** The one filter that is left after a click on the overview. */
export type SingleFilter =
  | { status: StatusKey }
  | { category: string }
  | { tracker: string }
  | { folder: string }
  | { special: SpecialFilter };

/** The filters of the sidebar; unlike the search they are kept between runs. */
@Injectable({ providedIn: 'root' })
export class SidebarFiltersService {
  private readonly filterService = inject(FilterService);
  private readonly settingsService = inject(SidebarSettingsService);
  private readonly settings = toSignal(this.settingsService.asObservable());

  private readonly _statusKeys = signal<ReadonlySet<string>>(new Set());
  public readonly statusKeys = this._statusKeys.asReadonly();

  /** Brings back the filters of the last run. Later it would undo what was set since then. */
  public async load(): Promise<void> {
    this.restore((await this.settingsService.load()).activeFilters);
  }

  public restore(activeFilters: SidebarActiveFilters): void {
    this.applyStatusKeys(activeFilters.statusKeys.filter((key) => key in STATUS_GROUPS));
    this.filterService.setTrackers(activeFilters.trackers);
    this.filterService.setSavePaths(activeFilters.savePaths);
    this.filterService.setCategories(activeFilters.categories);
    this.filterService.setTags(activeFilters.tags);
    this.filterService.setAdded(knownAdded(activeFilters.added));
  }

  public toggleStatus(key: string): void {
    if (key === 'all') {
      this._statusKeys.set(new Set());
      this.filterService.clearStates();
    } else {
      if (!(key in STATUS_GROUPS)) return;
      this.applyStatusKeys(toggled(this._statusKeys(), key));
    }
    this.persist();
  }

  public toggleTracker(key: string): void {
    if (key === 'all') this.filterService.clearTrackers();
    else this.filterService.setTrackers(toggled(this.filterService.external().trackers, key));
    this.persist();
  }

  public toggleSavePath(key: string): void {
    if (key === 'all') this.filterService.clearSavePaths();
    else this.filterService.setSavePaths(toggled(this.filterService.external().savePaths, key));
    this.persist();
  }

  public toggleCategory(key: string): void {
    if (key === 'all') this.filterService.clearCategories();
    else this.filterService.setCategories(toggled(this.filterService.external().categories, key));
    this.persist();
  }

  public toggleTag(key: string): void {
    if (key === 'all') this.filterService.clearTags();
    else this.filterService.setTags(toggled(this.filterService.external().tags, key));
    this.persist();
  }

  public setAdded(added: AddedFilter | null): void {
    this.filterService.setAdded(added);
    this.persist();
  }

  /** Replaces all filters with those of a saved filter, the column filters too. */
  public apply(content: SavedFilterContent): void {
    this.filterService.resetAll();
    this.restore(content);
    this.filterService.setSearch(content.search);
    this.filterService.setSpecial(content.special);
    this.persist();
  }

  /** Clears the search and the column filters too. */
  public clearAll(): void {
    this._statusKeys.set(new Set());
    this.filterService.resetAll();
    this.persist();
  }

  /** Replaces all filters with one. */
  public showOnly(filter: SingleFilter): void {
    this._statusKeys.set(new Set());
    this.filterService.resetAll();
    if ('status' in filter) this.applyStatusKeys([filter.status]);
    else if ('category' in filter) this.filterService.setCategories([filter.category]);
    else if ('tracker' in filter) this.filterService.setTrackers([filter.tracker]);
    else if ('folder' in filter) this.filterService.setSavePaths([filter.folder]);
    else this.filterService.setSpecial(filter.special);
    this.persist();
  }

  private applyStatusKeys(keys: Iterable<string>): void {
    const next = new Set(keys);
    this._statusKeys.set(next);
    this.filterService.setStates(
      new Set([...next].flatMap((key) => STATUS_GROUPS[key as StatusKey])),
    );
  }

  private persist(): void {
    const current = this.settings();
    const filters = this.filterService.external();
    this.settingsService.save({
      collapsed: current?.collapsed ?? DEFAULT_SIDEBAR_SETTINGS.collapsed,
      filterGroupsOpen: current?.filterGroupsOpen ?? DEFAULT_SIDEBAR_SETTINGS.filterGroupsOpen,
      activeFilters: {
        statusKeys: [...this._statusKeys()],
        trackers: [...filters.trackers],
        savePaths: [...filters.savePaths],
        categories: [...filters.categories],
        tags: [...filters.tags],
        added: filters.added ?? null,
      },
    });
  }
}

/** Null for a range this version does not know. */
function knownAdded(added: string | null | undefined): AddedFilter | null {
  return ADDED_FILTERS.find((known) => known === added) ?? null;
}

function toggled(current: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(current);
  if (!next.delete(key)) next.add(key);
  return next;
}
