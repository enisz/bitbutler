import type { ColumnState, FilterModel } from 'ag-grid-community';

export type TorrentListView = 'grid' | 'cards';

/** What the cards view can sort by; each is also a grid column id. */
export const CARD_SORT_KEYS = [
  'added_on',
  'name',
  'size',
  'progress',
  'dlspeed',
  'upspeed',
  'ratio',
  'last_activity',
] as const;

export type CardSortKey = (typeof CARD_SORT_KEYS)[number];

export interface TorrentListSort {
  key: CardSortKey;
  desc: boolean;
}

/** What the list can be grouped by. */
export const LIST_GROUPS = ['category', 'tracker', 'state', 'tag'] as const;
export type ListGroup = (typeof LIST_GROUPS)[number];

export type RowDoubleClickAction = 'SAVE_PATH' | 'DETAILS' | 'NONE' | 'INLINE_EDIT';

export interface TorrentListGridSettings {
  columnState: (ColumnState[] | string[]) | null;
  filterModel: FilterModel | null;
  pagination: boolean;
  animateRows: boolean;
  animateColumns: boolean;
  compactRows: boolean;
  rowDoubleClickAction: RowDoubleClickAction;
  pinnedTopHashes: string[];
  pinnedBottomHashes: string[];
  pausePollingOnModal: boolean;
  view: TorrentListView;
  listSort: TorrentListSort;
  listGroup: ListGroup | null;
  /** The keys of the closed groups. */
  closedGroups: Partial<Record<ListGroup, string[]>>;
}

export const DEFAULT_TORRENT_LIST_GRID_SETTINGS: TorrentListGridSettings = {
  columnState: [
    'status_dot',
    'name',
    'note',
    'size',
    'progress',
    'dlspeed',
    'upspeed',
    'eta',
    'downloaded',
    'uploaded',
    'ratio',
    'added_on',
    'save_path',
  ],
  filterModel: {},
  pagination: false,
  animateRows: true,
  animateColumns: true,
  compactRows: false,
  rowDoubleClickAction: 'DETAILS',
  pinnedTopHashes: [],
  pinnedBottomHashes: [],
  pausePollingOnModal: false,
  view: 'grid',
  listSort: { key: 'added_on', desc: true },
  listGroup: null,
  closedGroups: {},
};
