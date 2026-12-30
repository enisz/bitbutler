import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { ColumnState } from 'ag-grid-community';
import type { SavedSort } from '../models/saved-filter.model';
import {
  CARD_SORT_KEYS,
  CardSortKey,
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  TorrentListGridSettings,
  TorrentListView,
} from '../models/torrent-list-grid.model';
import { Torrent } from '../models/torrent.model';
import { FilterService } from './filter.service';
import { PlatformService } from './platform.service';
import { SelectionStoreService } from './selection-store.service';
import { TorrentListGridSettingsService } from './torrent-list-grid.settings.service';

const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' });

const byHash = (a: Torrent, b: Torrent) => (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0);

export function isCardSortKey(value: string): value is CardSortKey {
  return (CARD_SORT_KEYS as readonly string[]).includes(value);
}

/** The grid's stored column state with its sort replaced by the list sort. */
function sortColumnState(state: unknown, { key, desc }: SavedSort): ColumnState[] | null {
  if (!Array.isArray(state)) return null;
  return (state as ColumnState[]).map((column) =>
    column.colId === key
      ? { ...column, sort: desc ? 'desc' : 'asc', sortIndex: 0 }
      : { ...column, sort: null, sortIndex: null },
  );
}

function withSort(
  current: TorrentListGridSettings,
  { key, desc }: SavedSort,
): TorrentListGridSettings {
  const columnState = sortColumnState(current.columnState, { key, desc });
  return {
    ...current,
    // The cards keep their sort when they cannot sort by this column.
    listSort: isCardSortKey(key) ? { key, desc } : current.listSort,
    columnState: columnState ?? current.columnState,
  };
}

/** The state the grid and the cards view share: which one is shown, and how the list is sorted. */
@Injectable({ providedIn: 'root' })
export class TorrentListStateService {
  private readonly filterService = inject(FilterService);
  private readonly platform = inject(PlatformService);
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly settingsService = inject(TorrentListGridSettingsService);

  private readonly settings = toSignal(this.settingsService.asObservable(), {
    initialValue: DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  });

  public readonly view = computed<TorrentListView>(() =>
    this.platform.isPhone() ? 'cards' : this.settings().view,
  );
  public readonly sort = computed(() => this.settings().listSort, {
    equal: (a, b) => a.key === b.key && a.desc === b.desc,
  });

  /** The sort on the screen: the grid can also sort by columns that the cards cannot. */
  public readonly shownSort = computed<SavedSort>(
    () => {
      const { columnState, listSort } = this.settings();
      if (this.view() === 'cards' || !Array.isArray(columnState)) return listSort;
      const [first] = (columnState as ColumnState[])
        .filter((column) => column.sort)
        .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
      return first ? { key: first.colId, desc: first.sort === 'desc' } : listSort;
    },
    { equal: (a, b) => a.key === b.key && a.desc === b.desc },
  );

  public readonly items = computed<Torrent[]>(() => {
    const { key, desc } = this.sort();
    const direction = desc ? -1 : 1;
    const list = this.filterService.filtered().slice();

    if (key === 'name') {
      return list.sort((a, b) => {
        const order = NAME_COLLATOR.compare(a.name ?? '', b.name ?? '');
        return order !== 0 ? order * direction : byHash(a, b);
      });
    }

    return list.sort((a, b) => {
      const difference = (a[key] ?? 0) - (b[key] ?? 0);
      return difference !== 0 ? difference * direction : byHash(a, b);
    });
  });

  /**
   * Touch only, in both views: something is selected, so taps toggle and the selection bars show.
   * A mouse selection never changes what a click does.
   */
  public readonly selectionMode = computed(
    () => this.platform.isTouch() && this.selectionStore.selected().length > 0,
  );

  public selectAll(): void {
    this.selectionStore.set(this.items());
  }

  public clearSelection(): void {
    this.selectionStore.clear();
  }

  /** The same key flips the direction; a new one starts descending, except the name. */
  public setSort(key: CardSortKey): Promise<void> {
    return this.settingsService.update((current) => {
      const desc = key === current.listSort.key ? !current.listSort.desc : key !== 'name';
      return withSort(current, { key, desc });
    });
  }

  /** Sets key and direction as given (the settings pane), for the grid as well. */
  public applySort(sort: SavedSort): Promise<void> {
    return this.settingsService.update((current) => withSort(current, sort));
  }

  public setView(view: TorrentListView): Promise<void> {
    return this.settingsService.update((current) => ({ ...current, view }));
  }

  /** The grid was sorted by the user: follow it when the cards can sort by that column too. */
  public syncFromGrid(
    colId: string,
    sort: 'asc' | 'desc' | null,
    columnState?: ColumnState[],
  ): void {
    if (!sort || !isCardSortKey(colId)) return;
    const desc = sort === 'desc';
    void this.settingsService.update((current) =>
      current.listSort.key === colId && current.listSort.desc === desc
        ? null
        : // With the grid's own columns, or the older stored ones would be re-applied over them.
          {
            ...current,
            listSort: { key: colId, desc },
            columnState: columnState ?? current.columnState,
          },
    );
  }
}
