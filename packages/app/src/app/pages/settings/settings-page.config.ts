import {
  faArrowUpRightFromSquare,
  faArrowsRotate,
  faBell,
  faCircleInfo,
  faDownload,
  faFileExport,
  faFileImport,
  faFolderOpen,
  faFolderTree,
  faGauge,
  faGear,
  faHardDrive,
  faListOl,
  faPalette,
  faPercent,
  faPowerOff,
  faRightFromBracket,
  faRightLeft,
  faRotate,
  faServer,
  faTableList,
  faTags,
  faUpload,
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
            hasDefaults: true,
            loadComponent: () => import('./general/general').then((m) => m.General),
          },
          {
            kind: 'pane',
            id: 'appearance',
            labelKey: 'pages.settings.tab.general.label.appearance',
            descriptionKey: 'pages.settings.nav.pane.appearance.description',
            icon: faPalette,
            hasDefaults: true,
            loadComponent: () => import('./appearance/appearance').then((m) => m.Appearance),
          },
          {
            kind: 'pane',
            id: 'startup',
            labelKey: 'pages.settings.tab.general.label.startup',
            descriptionKey: 'pages.settings.nav.pane.startup.description',
            icon: faPowerOff,
            requires: 'startup',
            hasDefaults: true,
            loadComponent: () => import('./startup/startup').then((m) => m.Startup),
          },
          {
            kind: 'pane',
            id: 'notifications',
            labelKey: 'pages.settings.tab.general.label.notifications',
            descriptionKey: 'pages.settings.nav.pane.notifications.description',
            icon: faBell,
            hasDefaults: true,
            loadComponent: () =>
              import('./notifications/notifications').then((m) => m.Notifications),
          },
          {
            kind: 'pane',
            id: 'torrent-list',
            labelKey: 'pages.settings.tab.torrent-list-grid.title',
            descriptionKey: 'pages.settings.tab.torrent-list-grid.description',
            icon: faTableList,
            hasDefaults: true,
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
            hasDefaults: true,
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
            fillHeight: true,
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
        entries: [
          {
            kind: 'pane',
            id: 'polling',
            labelKey: 'pages.settings.tab.server.label.polling',
            descriptionKey: 'pages.settings.nav.pane.polling.description',
            icon: faRotate,
            hasDefaults: true,
            loadComponent: () => import('./polling/polling').then((m) => m.Polling),
          },
          {
            kind: 'pane',
            id: 'path-mappings',
            labelKey: 'pages.settings.tab.server.label.path-mappings',
            descriptionKey: 'pages.settings.nav.pane.path-mappings.description',
            icon: faRightLeft,
            requires: 'localFileSystem',
            hasDefaults: true,
            loadComponent: () =>
              import('./path-mappings/path-mappings').then((m) => m.PathMappings),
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
            id: 'tags',
            fillHeight: true,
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
            fillHeight: true,
            labelKey: 'pages.settings.tab.categories.title',
            descriptionKey: 'pages.settings.tab.categories.description',
            icon: faFolderTree,
            requiresPreferences: true,
            loadComponent: () =>
              import('../../components/managers/categories-manager/categories-manager').then(
                (m) => m.CategoriesManager,
              ),
          },
        ],
      },
      {
        labelKey: 'pages.settings.nav.group.data',
        entries: [
          {
            kind: 'action',
            id: 'import-torrents',
            labelKey: 'pages.settings.nav.action.import-torrents',
            icon: faDownload,
            requires: 'torrentArchive',
            command: { type: 'UI_IMPORT_TORRENTS' },
          },
          {
            kind: 'action',
            id: 'export-torrents',
            labelKey: 'pages.settings.nav.action.export-torrents',
            icon: faUpload,
            requires: 'torrentArchive',
            command: { type: 'UI_EXPORT_TORRENTS' },
          },
          {
            kind: 'action',
            id: 'import-configuration',
            labelKey: 'pages.settings.nav.action.import-configuration',
            icon: faFileImport,
            command: { type: 'UI_PICK_CONFIGURATION_IMPORT' },
          },
          {
            kind: 'action',
            id: 'export-configuration',
            labelKey: 'pages.settings.nav.action.export-configuration',
            icon: faFileExport,
            command: { type: 'UI_EXPORT_CONFIGURATION' },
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
            descriptionKey: 'pages.settings.tab.about.description',
            icon: faCircleInfo,
            loadComponent: () => import('./about-pane/about-pane').then((m) => m.AboutPane),
          },
          {
            kind: 'action',
            id: 'check-for-updates',
            labelKey: 'pages.settings.nav.action.check-for-updates',
            icon: faArrowsRotate,
            requires: 'autoUpdate',
            command: { type: 'UPDATE_CHECK_FOR_UPDATE', trigger: 'manual' },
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
