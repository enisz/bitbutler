export const QB_SETTINGS_TAB_IDS = [
  'connection',
  'bandwidth',
  'storage',
  'queue-limits',
  'seeding-ratios',
  'bittorrent',
  'rss',
] as const;
export type QbSettingsTabId = (typeof QB_SETTINGS_TAB_IDS)[number];

export type QbSettingsTabComponent = object;
