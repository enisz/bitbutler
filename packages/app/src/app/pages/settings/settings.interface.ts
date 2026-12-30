import { QB_SETTINGS_TAB_IDS } from '../qb-settings/qb-settings.interface';

export const SETTINGS_PANE_IDS = [
  'general',
  'appearance',
  'startup',
  'notifications',
  'torrent-list',
  'status-bar',
  'servers',
  'polling',
  'path-mappings',
  'tags',
  'categories',
  'saved-filters',
  'server-data',
  'server-log',
  'backup',
  'about',
  'updates',
  ...QB_SETTINGS_TAB_IDS,
] as const;
export type SettingsPaneId = (typeof SETTINGS_PANE_IDS)[number];

export interface NgSelectItem {
  value: string;
  label: string;
}

export type SettingsTabComponent = object;
