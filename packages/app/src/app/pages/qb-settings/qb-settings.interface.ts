export const QB_SETTINGS_TAB_IDS = [
  'bandwidth',
  'storage',
  'queue-limits',
  'seeding-ratios',
  'rss',
] as const;
export type QbSettingsTabId = (typeof QB_SETTINGS_TAB_IDS)[number];

export type QbSettingsTabComponent = object;
