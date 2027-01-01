import {
  faArrowUpRightFromSquare,
  faArrowsRotate,
  faBell,
  faBoxArchive,
  faCircleInfo,
  faCircleNodes,
  faDatabase,
  faFileLines,
  faFilter,
  faFolderOpen,
  faFolderTree,
  faGauge,
  faGear,
  faHardDrive,
  faListOl,
  faPalette,
  faPercent,
  faPlug,
  faPowerOff,
  faRightFromBracket,
  faRightLeft,
  faRotate,
  faRss,
  faServer,
  faTableList,
  faTags,
  faWindowMinimize,
} from '@fortawesome/free-solid-svg-icons';
import { SettingsPageConfig } from '../settings-shell/settings-shell.model';

export const SETTINGS_PAGE_BASE_PATH = '/pages/settings';

export function buildSettingsPageConfig(serverName: () => string): SettingsPageConfig {
  return {
    basePath: SETTINGS_PAGE_BASE_PATH,
    titleKey: 'pages.settings.title',
    groups: [
      {
        labelKey: 'pages.settings.nav.group.application',
        entries: [
          {
            kind: 'pane',
            id: 'general',
            labelKey: 'pages.settings.tab.general.title',
            descriptionKey: 'pages.settings.tab.general.description',
            icon: faGear,
            loadComponent: () => import('./general/general').then((m) => m.General),
          },
          {
            kind: 'pane',
            id: 'appearance',
            labelKey: 'pages.settings.tab.general.label.appearance',
            descriptionKey: 'pages.settings.nav.pane.appearance.description',
            icon: faPalette,
            loadComponent: () => import('./appearance/appearance').then((m) => m.Appearance),
          },
          {
            kind: 'pane',
            id: 'startup',
            labelKey: 'pages.settings.tab.general.label.startup',
            descriptionKey: 'pages.settings.nav.pane.startup.description',
            icon: faPowerOff,
            requires: 'startup',
            loadComponent: () => import('./startup/startup').then((m) => m.Startup),
          },
          {
            kind: 'pane',
            id: 'notifications',
            labelKey: 'pages.settings.tab.general.label.notifications',
            descriptionKey: 'pages.settings.nav.pane.notifications.description',
            icon: faBell,
            loadComponent: () =>
              import('./notifications/notifications').then((m) => m.Notifications),
          },
          {
            kind: 'pane',
            id: 'torrent-list',
            labelKey: 'pages.settings.tab.torrent-list-grid.title',
            descriptionKey: 'pages.settings.tab.torrent-list-grid.description',
            icon: faTableList,
            loadComponent: () =>
              import('./torrent-list-grid/torrent-list-grid').then((m) => m.TorrentListGrid),
          },
          {
            kind: 'pane',
            id: 'status-bar',
            labelKey: 'pages.settings.tab.status-bar.title',
            descriptionKey: 'pages.settings.tab.status-bar.description',
            icon: faWindowMinimize,
            hideOnPhone: true,
            loadComponent: () => import('./status-bar/status-bar').then((m) => m.StatusBar),
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.servers',
        entries: [
          {
            kind: 'pane',
            id: 'servers',
            fillHeight: 'always',
            labelKey: 'pages.settings.tab.servers.title',
            descriptionKey: 'pages.settings.tab.servers.description',
            icon: faServer,
            loadComponent: () =>
              import('../../components/managers/servers-manager/servers-manager').then(
                (m) => m.ServersManager,
              ),
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.current-server',
        labelParams: () => ({ name: serverName() }),
        requiresServer: true,
        entries: [
          {
            kind: 'pane',
            id: 'polling',
            labelKey: 'pages.settings.tab.server.label.polling',
            descriptionKey: 'pages.settings.nav.pane.polling.description',
            icon: faRotate,
            loadComponent: () => import('./polling/polling').then((m) => m.Polling),
          },
          {
            kind: 'pane',
            id: 'path-mappings',
            labelKey: 'pages.settings.tab.server.label.path-mappings',
            descriptionKey: 'pages.settings.nav.pane.path-mappings.description',
            icon: faRightLeft,
            requires: 'localFileSystem',
            loadComponent: () =>
              import('./path-mappings/path-mappings').then((m) => m.PathMappings),
          },
          {
            kind: 'pane',
            id: 'connection',
            labelKey: 'pages.qb-settings.tab.connection.title',
            descriptionKey: 'pages.qb-settings.tab.connection.description',
            icon: faPlug,
            requiresPreferences: true,
            loadComponent: () =>
              import('../qb-settings/connection/connection').then((m) => m.Connection),
          },
          {
            kind: 'pane',
            id: 'bandwidth',
            labelKey: 'pages.qb-settings.tab.bandwidth.title',
            descriptionKey: 'pages.qb-settings.tab.bandwidth.description',
            icon: faGauge,
            requiresPreferences: true,
            loadComponent: () =>
              import('../qb-settings/bandwidth/bandwidth').then((m) => m.Bandwidth),
          },
          {
            kind: 'pane',
            id: 'storage',
            labelKey: 'pages.qb-settings.tab.storage.title',
            descriptionKey: 'pages.qb-settings.tab.storage.description',
            icon: faHardDrive,
            requiresPreferences: true,
            loadComponent: () => import('../qb-settings/storage/storage').then((m) => m.Storage),
          },
          {
            kind: 'pane',
            id: 'queue-limits',
            labelKey: 'pages.qb-settings.tab.queue-limits.title',
            descriptionKey: 'pages.qb-settings.tab.queue-limits.description',
            icon: faListOl,
            requiresPreferences: true,
            loadComponent: () =>
              import('../qb-settings/queue-limits/queue-limits').then((m) => m.QueueLimits),
          },
          {
            kind: 'pane',
            id: 'seeding-ratios',
            labelKey: 'pages.qb-settings.tab.seeding-ratios.title',
            descriptionKey: 'pages.qb-settings.tab.seeding-ratios.description',
            icon: faPercent,
            requiresPreferences: true,
            loadComponent: () =>
              import('../qb-settings/seeding-ratios/seeding-ratios').then((m) => m.SeedingRatios),
          },
          {
            kind: 'pane',
            id: 'bittorrent',
            labelKey: 'pages.qb-settings.tab.bittorrent.title',
            descriptionKey: 'pages.qb-settings.tab.bittorrent.description',
            icon: faCircleNodes,
            requiresPreferences: true,
            loadComponent: () =>
              import('../qb-settings/bittorrent/bittorrent').then((m) => m.Bittorrent),
          },
          {
            kind: 'pane',
            id: 'rss',
            labelKey: 'pages.qb-settings.tab.rss.title',
            descriptionKey: 'pages.qb-settings.tab.rss.description',
            icon: faRss,
            requiresPreferences: true,
            loadComponent: () => import('../qb-settings/rss/rss').then((m) => m.QbRss),
          },
          {
            kind: 'pane',
            id: 'tags',
            fillHeight: 'always',
            labelKey: 'pages.settings.tab.tags.title',
            descriptionKey: 'pages.settings.tab.tags.description',
            icon: faTags,
            requiresPreferences: true,
            loadComponent: () =>
              import('../../components/managers/tags-manager/tags-manager').then(
                (m) => m.TagsManager,
              ),
          },
          {
            kind: 'pane',
            id: 'categories',
            fillHeight: 'always',
            labelKey: 'pages.settings.tab.categories.title',
            descriptionKey: 'pages.settings.tab.categories.description',
            icon: faFolderTree,
            requiresPreferences: true,
            loadComponent: () =>
              import('../../components/managers/categories-manager/categories-manager').then(
                (m) => m.CategoriesManager,
              ),
          },
          {
            kind: 'pane',
            id: 'saved-filters',
            fillHeight: 'always',
            labelKey: 'components.saved-filter.title',
            descriptionKey: 'components.saved-filter.description',
            icon: faFilter,
            loadComponent: () =>
              import('../../components/managers/saved-filters-manager/saved-filters-manager').then(
                (m) => m.SavedFiltersManager,
              ),
          },
          {
            kind: 'pane',
            id: 'server-data',
            labelKey: 'pages.settings.tab.server-data.title',
            descriptionKey: 'pages.settings.tab.server-data.description',
            icon: faDatabase,
            loadComponent: () => import('./server-data/server-data').then((m) => m.ServerData),
          },
          {
            kind: 'pane',
            id: 'server-log',
            fillHeight: 'always',
            labelKey: 'pages.settings.tab.server-log.title',
            descriptionKey: 'pages.settings.tab.server-log.description',
            icon: faFileLines,
            loadComponent: () => import('./server-log/server-log').then((m) => m.ServerLog),
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.data',
        entries: [
          {
            kind: 'pane',
            id: 'backup',
            labelKey: 'pages.settings.tab.backup.title',
            descriptionKey: 'pages.settings.tab.backup.description',
            icon: faBoxArchive,
            loadComponent: () => import('./backup/backup').then((m) => m.Backup),
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.help',
        entries: [
          {
            kind: 'pane',
            id: 'about',
            labelKey: 'pages.settings.tab.about.title',
            icon: faCircleInfo,
            loadComponent: () => import('./about-pane/about-pane').then((m) => m.AboutPane),
          },
          {
            kind: 'pane',
            id: 'updates',
            labelKey: 'pages.settings.tab.updates.title',
            descriptionKey: 'pages.settings.tab.updates.description',
            icon: faArrowsRotate,
            loadComponent: () => import('./updates/updates').then((m) => m.Updates),
          },
          {
            kind: 'action',
            id: 'open-logs-folder',
            labelKey: 'pages.settings.nav.action.open-logs-folder',
            icon: faFolderOpen,
            requires: 'logsFolder',
            command: { type: 'UI_OPEN_LOGS_FOLDER' },
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.session',
        entries: [
          {
            kind: 'action',
            id: 'disconnect',
            labelKey: 'pages.settings.nav.action.disconnect',
            icon: faRightFromBracket,
            requiresServer: true,
            command: { type: 'UI_DISCONNECT' },
          },
          {
            kind: 'action',
            id: 'quit',
            labelKey: 'pages.settings.nav.action.quit',
            icon: faArrowUpRightFromSquare,
            requires: 'quit',
            danger: true,
            command: { type: 'UI_QUIT' },
          },
        ],
      },
    ],
  };
}

/** The panes that are of no use without a signed-in server. */
export function serverBoundPaneIds(config: SettingsPageConfig): ReadonlySet<string> {
  return new Set(
    config.groups
      .filter((group) => group.requiresServer)
      .flatMap((group) => group.entries)
      .filter((entry) => entry.kind === 'pane')
      .map((entry) => entry.id),
  );
}
