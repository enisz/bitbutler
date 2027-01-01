import type {
  BbeMetadata,
  BbeServerInfo,
  BitButlerAPI,
  BitButlerQbAPI,
  ExportDoneEvent,
  ExportProgressEvent,
  ExportStartPayload,
  ExportTorrentFileItem,
  ExportTorrentFilesResult,
  ImportDoneEvent,
  ImportProgressEvent,
  ImportStartPayload,
  MenuClickPayload,
  QbPollEvent,
  RendererLogEntry,
  TorrentAddJob,
  TorrentAddJobPayload,
  TorrentDraft,
  UpdaterEvent,
  WindowState,
} from '@bitbutler/shared';
import { contextBridge, ipcRenderer, webUtils } from 'electron';

let cachedWindowState: WindowState | null = null;
ipcRenderer.on('window:state-change', (_event, state) => {
  cachedWindowState = state as WindowState;
});

function makeIpcSubscription<T>(
  channel: string,
  mapPayload: (payload: unknown) => T,
  callback: ((payload: T) => void) | undefined,
): () => void {
  if (typeof callback !== 'function') return () => {};

  const handler = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
    try {
      callback(mapPayload(payload));
    } catch (e) {
      console.error(`[preload] handler failed for ${channel}`, e);
    }
  };

  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

// Local on purpose: a sandboxed preload cannot load runtime values from @bitbutler/shared.
// The mapped type makes a missing or misspelled method a compile error.
const QB_BRIDGE_METHODS: { [G in keyof BitButlerQbAPI]: { [M in keyof BitButlerQbAPI[G]]: true } } =
  {
    auth: { login: true, logout: true, hasCookie: true },
    app: { preferences: true, setPreferences: true },
    log: { main: true, peers: true },
    clientData: { load: true, store: true },
    sync: { maindata: true, torrentPeers: true },
    poll: { start: true, stop: true, configure: true, startPeers: true, stopPeers: true },
    torrents: {
      properties: true,
      info: true,
      trackers: true,
      addTrackers: true,
      editTracker: true,
      removeTrackers: true,
      addPeers: true,
      webseeds: true,
      addWebSeeds: true,
      editWebSeed: true,
      removeWebSeeds: true,
      files: true,
      pieceStates: true,
      setLocation: true,
      rename: true,
      renameFile: true,
      renameFolder: true,
      filePrio: true,
      increasePrio: true,
      decreasePrio: true,
      topPrio: true,
      bottomPrio: true,
      delete: true,
      recheck: true,
      reannounce: true,
      stop: true,
      start: true,
      setForceStart: true,
      setSuperSeeding: true,
      setAutoManagement: true,
      addTags: true,
      removeTags: true,
      removeAllTags: true,
      tags: true,
      createTags: true,
      deleteTags: true,
      setCategory: true,
      clearCategory: true,
      categories: true,
      createCategory: true,
      editCategory: true,
      removeCategories: true,
      setShareLimits: true,
      downloadLimit: true,
      setDownloadLimit: true,
      uploadLimit: true,
      setUploadLimit: true,
      setDownloadPath: true,
      toggleSequentialDownload: true,
      toggleFirstLastPiecePrio: true,
    },
    transfer: {
      downloadLimit: true,
      setDownloadLimit: true,
      uploadLimit: true,
      setUploadLimit: true,
      connectionStatus: true,
      speedLimitsMode: true,
      toggleSpeedLimitsMode: true,
      banPeers: true,
    },
    rss: {
      items: true,
      addFeed: true,
      removeItem: true,
      moveItem: true,
      refreshItem: true,
      markAsRead: true,
      rules: true,
      setRule: true,
      renameRule: true,
      removeRule: true,
    },
  };

/** Every bridge method forwards over the single allowlisted `qb:call` channel. */
function buildQbBridge(): BitButlerQbAPI {
  const bridge: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {};
  for (const [group, methods] of Object.entries(QB_BRIDGE_METHODS)) {
    bridge[group] = {};
    for (const method of Object.keys(methods)) {
      bridge[group][method] = (...args) =>
        ipcRenderer.invoke('qb:call', `${group}.${method}`, args);
    }
  }
  return bridge as unknown as BitButlerQbAPI;
}

const api: BitButlerAPI = {
  appPlatform: ipcRenderer.sendSync('electron:get-app-platform'),
  systemConfirmsCopy: false,
  electron: {
    isDev: () => ipcRenderer.invoke('electron:is-dev'),
    openExternalUrl: (url) => ipcRenderer.invoke('electron:open-external-url', url),
    showOpenDialog: (defaultPath) => ipcRenderer.invoke('electron:show-open-dialog', defaultPath),
    openPath: (path) => ipcRenderer.invoke('electron:open-path', path),
    showItemInFolder: (path) => ipcRenderer.invoke('electron:show-item-in-folder', path),
    getPlatform: () => ipcRenderer.invoke('electron:get-platform'),
    checkForUpdate: () => ipcRenderer.invoke('electron:check-for-update'),
    setLoginItem: (settings) => ipcRenderer.invoke('electron:set-login-item', settings),
    getDownloadsPath: () => ipcRenderer.invoke('electron:get-downloads-path'),
    quit: () => ipcRenderer.send('electron:quit'),
    openLogsFolder: () => ipcRenderer.send('electron:open-logs-folder'),
  },

  updater: {
    getCapability: () => ipcRenderer.invoke('updater:get-capability'),
    updateNow: () => ipcRenderer.invoke('updater:update-now'),
    cancelDownload: () => ipcRenderer.invoke('updater:cancel-download'),
    onEvent: (callback) => makeIpcSubscription('updater:event', (e) => e as UpdaterEvent, callback),
  },

  server: {
    list: () => ipcRenderer.invoke('server:list'),
    add: (server) => ipcRenderer.invoke('server:add', server),
    update: (payload) => ipcRenderer.invoke('server:update', payload),
    delete: ({ id }) => ipcRenderer.invoke('server:delete', { id }),
    getById: ({ id }) => ipcRenderer.invoke('server:getById', { id }),
    getByHost: ({ host }) => ipcRenderer.invoke('server:getByHost', { host }),
    setActive: (id) => ipcRenderer.send('server:set-active', id),
  },

  view: {
    setActive: (viewId: string) => ipcRenderer.send('view:set-active', viewId),
  },

  qb: {
    ...buildQbBridge(),
  },

  qbPoll: {
    onEvent: (callback) =>
      makeIpcSubscription('qb:pollEvent', (event) => event as QbPollEvent, callback),
  },

  torrentQueue: {
    enqueue: (payload: TorrentAddJobPayload) => ipcRenderer.invoke('qb:enqueueTorrentAdd', payload),
    list: () => ipcRenderer.invoke('qb:listTorrentAddJobs'),
    retry: (jobId) => ipcRenderer.invoke('qb:retryTorrentAddJob', jobId),
    dismiss: (jobId) => ipcRenderer.invoke('qb:dismissTorrentAddJob', jobId),
    onUpdate: (callback) =>
      makeIpcSubscription('qb:torrentAddJobUpdate', (job) => job as TorrentAddJob, callback),
  },

  window: {
    maximize: () => ipcRenderer.invoke('window:maximize'),
    unmaximize: () => ipcRenderer.invoke('window:unmaximize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    setSize: (width, height) => ipcRenderer.invoke('window:set-size', width, height),

    setOpenFilesEnabled: (enabled) =>
      ipcRenderer.invoke('window:open-files:set-enabled', !!enabled),

    onOpenFiles: (callback) =>
      makeIpcSubscription(
        'bb:open-files',
        (paths) =>
          Array.isArray(paths)
            ? ((paths as unknown[]).filter((p) => typeof p === 'string') as string[])
            : [],
        callback,
      ),

    onTorrentDrafts: (callback) =>
      makeIpcSubscription(
        'bb:torrent-drafts',
        (drafts) => {
          if (!Array.isArray(drafts)) return [] as TorrentDraft[];
          return (drafts as unknown[]).filter((d) => d && typeof d === 'object') as TorrentDraft[];
        },
        callback,
      ),

    onStateChange: (callback) => {
      const unsubscribe = makeIpcSubscription(
        'window:state-change',
        (state) => state as WindowState,
        callback,
      );
      if (cachedWindowState) {
        try {
          callback(cachedWindowState);
        } catch {}
      }
      return unsubscribe;
    },

    drainOpenFiles: () => ipcRenderer.invoke('window:open-files:drain'),
    drainOpenTorrents: () => ipcRenderer.invoke('window:open-torrents:drain'),
    onOpenLinks: () => () => undefined,
    onBack: () => () => undefined,
    onOpenBbe: (callback) =>
      makeIpcSubscription('bb:open-bbe', (p) => (typeof p === 'string' ? p : ''), callback),
    drainOpenBbe: () => ipcRenderer.invoke('window:open-bbe:drain'),
    // Only here can the path of a dropped file be known.
    openDroppedFiles: (files) =>
      ipcRenderer.invoke(
        'window:open-files:dropped',
        files.map((file) => webUtils.getPathForFile(file)),
      ),
  },

  torrent: {
    parse: (payload) => ipcRenderer.invoke('torrent:parse', payload),
    deleteFile: (payload) => ipcRenderer.invoke('torrent:delete-file', payload),
    scanFolder: (payload) => ipcRenderer.invoke('torrent:scan-folder', payload),
  },

  menu: {
    onClick: (handler) =>
      makeIpcSubscription(
        'menu:clicked',
        (payload) => (payload ?? {}) as MenuClickPayload,
        handler,
      ),
  },

  notification: {
    show: (payload) => ipcRenderer.invoke('notification:show', payload),
  },

  log: {
    write: (entry: RendererLogEntry) => ipcRenderer.send('log:write', entry),
  },

  settings: {
    get: (payload) => ipcRenderer.invoke('settings:get', payload),
    upsert: (payload) => ipcRenderer.invoke('settings:upsert', payload),
    delete: (payload) => ipcRenderer.invoke('settings:delete', payload),
  },

  i18n: {
    languageChanged: (lang) => ipcRenderer.send('i18n:language-changed', { lang }),
  },

  // Only Android restricts it.
  localNetwork: {
    getState: async () => 'granted',
    request: async () => 'granted',
    openSettings: async () => undefined,
  },

  config: {
    exportToFile: () => ipcRenderer.invoke('config:export'),
    openPicker: () => ipcRenderer.invoke('config:open-picker'),
    read: (payload) => ipcRenderer.invoke('config:read', payload),
    importFile: (payload) => ipcRenderer.invoke('config:import', payload),
  },

  export: {
    start: (payload: ExportStartPayload) => ipcRenderer.send('export:start', payload),
    cancel: () => ipcRenderer.send('export:cancel'),
    openBbePicker: () => ipcRenderer.invoke('export:open-bbe-picker'),
    pickSavePath: (suggestedName) => ipcRenderer.invoke('export:pick-save-path', suggestedName),
    readBbe: (payload: { path: string }) =>
      ipcRenderer.invoke('export:read-bbe', payload) as Promise<BbeMetadata>,
    getServerInfo: (serverId: string) =>
      ipcRenderer.invoke('export:get-server-info', { serverId }) as Promise<BbeServerInfo>,
    saveTorrentFiles: (payload: { serverId: string; items: ExportTorrentFileItem[] }) =>
      ipcRenderer.invoke('export:save-torrent-files', payload) as Promise<ExportTorrentFilesResult>,
    importStart: (payload: ImportStartPayload) => ipcRenderer.send('import:start', payload),
    importCancel: () => ipcRenderer.send('import:cancel'),
    onProgress: (cb: (e: ExportProgressEvent) => void) =>
      makeIpcSubscription('export:progress', (e) => e as ExportProgressEvent, cb),
    onDone: (cb: (e: ExportDoneEvent) => void) =>
      makeIpcSubscription('export:done', (e) => e as ExportDoneEvent, cb),
    onError: (cb: (e: { message: string }) => void) =>
      makeIpcSubscription('export:error', (e) => e as { message: string }, cb),
    onImportProgress: (cb: (e: ImportProgressEvent) => void) =>
      makeIpcSubscription('import:progress', (e) => e as ImportProgressEvent, cb),
    onImportDone: (cb: (e: ImportDoneEvent) => void) =>
      makeIpcSubscription('import:done', (e) => e as ImportDoneEvent, cb),
    onImportError: (cb: (e: { message: string }) => void) =>
      makeIpcSubscription('import:error', (e) => e as { message: string }, cb),
  },
};

contextBridge.exposeInMainWorld('bitbutler', api);
