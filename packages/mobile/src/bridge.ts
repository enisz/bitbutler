import { type CorePlatform, setCorePlatform } from '@bitbutler/core/platform.js';
import {
  dismissTorrentAddJob,
  enqueueTorrentAdd,
  listTorrentAddJobs,
  retryTorrentAddJob,
} from '@bitbutler/core/qb/add-queue.js';
import { dispatchQbCall } from '@bitbutler/core/qb/dispatch.js';
import {
  type BitButlerAPI,
  type BitButlerQbAPI,
  QB_METHODS,
  type QbPollEvent,
  type TorrentAddJob,
} from '@bitbutler/shared';
import type { AppPlugin } from '@capacitor/app';
import type { BrowserPlugin } from '@capacitor/browser';
import { createBackButton, restInBackground } from './app-events.js';
import { fromBase64 } from './base64.js';
import { createConfiguration } from './configuration.js';
import { createEventHub } from './event-hub.js';
import type { PickedFile } from './file-picker.js';
import { type NativeHttp, createSendHttp } from './http-client.js';
import { type LocalNetworkPlugin, createLocalNetwork } from './local-network.js';
import { type OpenedItems, type OpenedItemsPlugin, createOpenedItems } from './opened-items.js';
import { type PasswordStorage, createServers } from './servers.js';
import { createSettings } from './settings.js';
import {
  type FileStorage,
  type ShareSheet,
  createFileSharing,
  isMissingFile,
} from './shared-files.js';
import { MobileStore, type PreferencesStorage } from './store.js';
import { type SystemInfoPlugin, confirmsCopy, readSystemInfo } from './system-info.js';
import { UNAVAILABLE, createTorrentFiles } from './torrents.js';
import { type AppUpdatePlugin, createUpdater } from './updater.js';

export interface MobilePlugins {
  http: NativeHttp;
  preferences: PreferencesStorage;
  passwords: PasswordStorage;
  files: FileStorage;
  share: ShareSheet;
  browser: Pick<BrowserPlugin, 'open'>;
  app: Pick<AppPlugin, 'exitApp' | 'minimizeApp' | 'addListener'>;
  opened: OpenedItemsPlugin;
  localNetwork: LocalNetworkPlugin;
  system: SystemInfoPlugin;
  update: AppUpdatePlugin;
  pickFile(): Promise<PickedFile | undefined>;
}

const nothing = (): void => undefined;
const nothingAsync = async (): Promise<void> => undefined;
/** A subscription to an event that never comes on a phone. */
const neverFires = () => nothing;
const unavailable = async (): Promise<never> => {
  throw new Error(UNAVAILABLE);
};

/** `window.bitbutler` of the phone, and the platform of the core behind it. */
export async function buildBridge(plugins: MobilePlugins): Promise<BitButlerAPI> {
  const store = await MobileStore.open(plugins.preferences);
  const servers = createServers(store, plugins.passwords);
  const opened = createOpenedItems(plugins.opened);
  const shareFiles = createFileSharing(plugins.files, plugins.share);
  const torrentFiles = createTorrentFiles(shareFiles, opened.forget);
  const polls = createEventHub<QbPollEvent>('qbPoll');
  const addJobs = createEventHub<TorrentAddJob>('torrentQueue');

  setCorePlatform({
    sendHttp: createSendHttp(plugins.http),
    servers: servers.core,
    files: createCoreFiles(plugins.files, opened),
    // The session and the server state are for the desktop's menu and tray.
    events: { poll: polls.emit, addJob: addJobs.emit, session: nothing, serverState: nothing },
  });

  restInBackground(plugins.app);

  const info = await readSystemInfo(plugins.system);
  const updater = createUpdater(plugins.update, info);

  return {
    appPlatform: 'mobile',
    systemConfirmsCopy: confirmsCopy(info),

    electron: {
      isDev: async () => !!info?.developer,
      openExternalUrl: (url) => openWebLink(plugins.browser, url),
      showOpenDialog: unavailable,
      openPath: unavailable,
      showItemInFolder: unavailable,
      getPlatform: async () => 'android',
      checkForUpdate: updater.checkForUpdate,
      setLoginItem: nothingAsync,
      getDownloadsPath: async () => '',
      quit: () => void plugins.app.exitApp(),
      openLogsFolder: nothing,
    },

    updater: updater.api,

    server: isolate(servers.api),
    view: { setActive: nothing },
    qb: buildQbBridge(),
    qbPoll: { onEvent: polls.subscribe },

    torrentQueue: {
      ...isolate({
        enqueue: async (payload) => enqueueTorrentAdd(payload),
        list: async () => listTorrentAddJobs(),
        retry: async (jobId) => retryTorrentAddJob(jobId),
        dismiss: async (jobId) => dismissTorrentAddJob(jobId),
      } satisfies Omit<BitButlerAPI['torrentQueue'], 'onUpdate'>),
      onUpdate: addJobs.subscribe,
    },

    window: {
      maximize: nothingAsync,
      unmaximize: nothingAsync,
      toggleMaximize: nothingAsync,
      setSize: nothingAsync,
      onStateChange: neverFires,
      onOpenFiles: neverFires,
      drainOpenFiles: async () => [],
      ...opened.window,
      ...createBackButton(plugins.app),
      drainOpenTorrents: async () => [],
      onOpenBbe: neverFires,
      drainOpenBbe: async () => [],
      openDroppedFiles: async () => undefined,
    },

    torrent: torrentFiles.torrent,
    menu: { onClick: neverFires },

    // `ok`, or the app would ask for the browser's own notification permission.
    notification: { show: async () => ({ ok: true, shown: false }) },

    // The console goes to Android's log by itself; writing to it from here would loop.
    log: { write: nothing },

    settings: isolate(createSettings(store)),
    i18n: { languageChanged: nothing },
    localNetwork: createLocalNetwork(plugins.localNetwork),

    config: isolate(
      createConfiguration({
        store,
        forget: servers.forget,
        shareFiles,
        pickFile: plugins.pickFile,
      }),
    ),

    export: {
      start: nothing,
      cancel: nothing,
      openBbePicker: unavailable,
      pickSavePath: unavailable,
      readBbe: unavailable,
      getServerInfo: unavailable,
      saveTorrentFiles: torrentFiles.saveTorrentFiles,
      importStart: nothing,
      importCancel: nothing,
      onProgress: neverFires,
      onDone: neverFires,
      onError: neverFires,
      onImportProgress: neverFires,
      onImportDone: neverFires,
      onImportError: neverFires,
    },
  };
}

function buildQbBridge(): BitButlerQbAPI {
  const bridge: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {};
  for (const name of QB_METHODS) {
    const [group, method] = name.split('.');
    bridge[group] ??= {};
    bridge[group][method] = isolated((...args) => dispatchQbCall(name, args));
  }
  return bridge as unknown as BitButlerQbAPI;
}

type AnyFunction = (...args: never[]) => unknown;

/**
 * Copies what goes in and what comes out, as the desktop's IPC does. The core and the interface
 * live in one process here, and neither may change the objects of the other.
 */
function isolated<F extends AnyFunction>(fn: F): F {
  return ((...args: Parameters<F>) => {
    const result = fn(...structuredClone(args));
    return result instanceof Promise ? result.then((value) => structuredClone(value)) : result;
  }) as F;
}

function isolate<T extends object>(group: T): T {
  return Object.fromEntries(
    Object.entries(group).map(([name, fn]) => [name, isolated(fn as AnyFunction)]),
  ) as T;
}

async function openWebLink(browser: MobilePlugins['browser'], url: string): Promise<void> {
  if (!URL.canParse(url) || !['http:', 'https:'].includes(new URL(url).protocol)) {
    console.warn('[BitButler][mobile] Refused to open a link that is not a web address.');
    return;
  }
  await browser.open({ url });
}

function createCoreFiles(files: FileStorage, opened: OpenedItems): CorePlatform['files'] {
  const orMissing = (error: unknown): never => {
    if (!isMissingFile(error)) throw error;
    throw Object.assign(new Error((error as Error).message), { code: 'ENOENT' });
  };
  return {
    async read(path) {
      const content = opened.read(path);
      if (content) return content;
      const { data } = await files.readFile({ path }).catch(orMissing);
      // Text on Android; the web version of the plugin returns a Blob.
      return typeof data === 'string' ? fromBase64(data) : new Uint8Array(await data.arrayBuffer());
    },
    async delete(path) {
      if (!opened.forget(path)) await files.deleteFile({ path }).catch(orMissing);
    },
  };
}
