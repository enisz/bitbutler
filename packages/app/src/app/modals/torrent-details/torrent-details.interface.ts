import { Type } from '@angular/core';

export type TorrentDetailTabId = 'general' | 'trackers' | 'peers' | 'http-sources' | 'content';

export interface Tab {
  id: TorrentDetailTabId;
  /** Translation key of the tab title. */
  labelKey: string;
  loadComponent: () => Promise<Type<TorrentDetailTabComponent>>;
}

export type TorrentDetailTabComponent = object;
