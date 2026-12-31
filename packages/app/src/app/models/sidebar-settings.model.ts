import type { AddedFilter } from '../services/filter.service';

export interface SidebarFilterGroupsOpen {
  status: boolean;
  trackers: boolean;
  categories: boolean;
  tags: boolean;
  savePaths: boolean;
  rssFeeds: boolean;
  rssWatches: boolean;
}

export interface SidebarActiveFilters {
  statusKeys: string[];
  trackers: string[];
  savePaths: string[];
  categories: string[];
  tags: string[];
  /** Not stored by older versions. */
  added?: AddedFilter | null;
}

export interface SidebarSettings {
  collapsed: boolean;
  filterGroupsOpen: SidebarFilterGroupsOpen;
  activeFilters: SidebarActiveFilters;
}

export const DEFAULT_SIDEBAR_SETTINGS: SidebarSettings = {
  collapsed: false,
  filterGroupsOpen: {
    status: true,
    trackers: true,
    categories: true,
    tags: true,
    savePaths: true,
    rssFeeds: true,
    rssWatches: true,
  },
  activeFilters: {
    statusKeys: [],
    trackers: [],
    savePaths: [],
    categories: [],
    tags: [],
  },
};
