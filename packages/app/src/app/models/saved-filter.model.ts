import type { AddedFilter, SpecialFilter } from '../services/filter.service';
import type { ListGroup } from './torrent-list-grid.model';

export const FILTER_NAME_MAX_LENGTH = 60;

/** A grid column; not all of them can sort the cards. */
export interface SavedSort {
  key: string;
  desc: boolean;
}

/** What the list shows and in which order. The column filters are the grid's own. */
export interface SavedFilterContent {
  search: string;
  statusKeys: string[];
  trackers: string[];
  savePaths: string[];
  categories: string[];
  tags: string[];
  special: SpecialFilter | null;
  added: AddedFilter | null;
  sort: SavedSort;
  group: ListGroup | null;
}

export interface SavedFilter {
  id: string;
  name: string;
  updatedAt: number;
  content: SavedFilterContent;
}

/** What is stored for one server, in the order of the chips. */
export interface SavedFilters {
  filters: SavedFilter[];
}
