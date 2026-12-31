import type {
  BbcImportPayload,
  BbcImportResult,
  BbcMetadata,
} from './models/configuration.model.js';
import type { HostPlatform, UpdateCheckResponse } from './models/electron.model.js';
import type { RendererLogEntry } from './models/log.model.js';
import type { NewServer, ServerRecord } from './models/server.model.js';
import type { TorrentAddJob, TorrentAddJobPayload } from './models/torrent-add-job.model.js';
import type { TorrentDraft, TorrentDraftSource } from './models/torrent-draft.model.js';
import type { UpdateCapability, UpdaterEvent } from './models/updater.model.js';
import type { WindowState } from './models/window.model.js';
import type { BitButlerQbAPI, QbPollEvent } from './qb.types.js';

export type SelectedTorrentInput =
  { name: string; path: string } | { name: string; bytes: number[] };

export type BitButlerQbTorrentsAddPayload = {
  id: string;
  torrents: SelectedTorrentInput[];
  urls?: string[];
  options?: Record<string, unknown>;
};

export type MenuClickPayload = { action: string; ts: number; viewId?: string };

export type TorrentParsePayload = {
  source?: TorrentDraftSource;
  path?: string;
  originalName?: string;
  bytes?: number[];
};

export type ExportScope = 'all' | 'filtered' | 'selected';
export type ExportCategoryScope = 'all' | 'assigned';
export type ExportTagScope = 'all' | 'assigned';
export type ExportMode = 'full' | 'legacy';
export type ImportStartMode = 'paused' | 'active' | 'all';

export type ImportRestoreField =
  | 'save_path'
  | 'categories'
  | 'tags'
  | 'speed_limits'
  | 'share_limits'
  | 'renames'
  | 'priorities'
  | 'auto_tmm'
  | 'sequential_download'
  | 'super_seeding'
  | 'first_last_piece_prio';

export interface ExportStartPayload {
  serverId: string;
  serverName: string;
  scope: ExportScope;
  categoryScope: ExportCategoryScope;
  tagScope: ExportTagScope;
  hashes: string[];
  destDir: string;
  filename: string;
}

export interface ExportProgressEvent {
  current: number;
  total: number;
  name: string;
  skipped: number;
}

/** A setting the import could not put back on a torrent it added; `start` is the resume after it. */
export type ImportSettingFailure = ImportRestoreField | 'start';

/** A setting that did not come back, with the error qBittorrent gave, as it gave it. */
export interface ImportSettingProblem {
  setting: ImportSettingFailure;
  message: string;
}

export interface ImportDoneEvent {
  total: number;
  failed: number;
  alreadyExisted: number;
  /** Torrents that were added without every setting, by lower-case hash. */
  partial: Record<string, ImportSettingProblem[]>;
}

export interface ImportProgressEvent {
  current: number;
  total: number;
  name: string;
  hash: string;
  success: boolean;
}

export interface ExportDoneEvent {
  path: string;
  total: number;
  skipped: number;
  categories: number;
  tags: number;
  fileSize: number;
}

export interface ExportTorrentFileItem {
  hash: string;
  name: string;
}

export interface ExportTorrentFilesResult {
  cancelled: boolean;
  savedPaths: string[];
  failed: { hash: string; name: string; error: string }[];
}

export interface BbeTorrentFile {
  index: number;
  name: string;
  priority: number;
}

export interface BbeTorrentEntry {
  hash: string;
  name: string;
  failed: boolean;
  error?: string;
  save_path?: string;
  category?: string;
  tags?: string[];
  up_limit?: number;
  dl_limit?: number;
  auto_tmm?: boolean;
  ratio_limit?: number;
  seeding_time_limit?: number;
  inactive_seeding_time_limit?: number;
  /** qBittorrent 5.1+ only; older archives and servers leave it out. */
  share_limit_action?: string;
  /** Newer qBittorrent only. */
  share_limits_mode?: string;
  super_seeding?: boolean;
  sequential_download?: boolean;
  first_last_piece_prio?: boolean;
  magnet_link?: string;
  state?: string;
  files?: BbeTorrentFile[];
}

export interface BbeMetadata {
  version: number;
  exported_at: number;
  source_server: string;
  source_server_name?: string;
  export_mode: ExportMode;
  torrents: BbeTorrentEntry[];
  categories?: Record<string, { name: string; savePath: string }>;
  tags?: string[];
}

export interface BbePathMapping {
  from: string;
  to: string;
}

export interface BbeServerInfo {
  webapiVersion: string;
  qbVersion: string;
  isFullMode: boolean;
}

export interface ImportStartPayload {
  serverId: string;
  bbePath: string;
  restoreFields: ImportRestoreField[];
  startMode: ImportStartMode;
  pathMappings: BbePathMapping[];
  restoreCategories: boolean;
  restoreTags: boolean;
  categoryPathMappings: BbePathMapping[];
  overwriteCategories: boolean;
  skipHashes: string[];
}

export type AppPlatform = 'desktop' | 'mobile';

export type LocalNetworkState = 'granted' | 'prompt' | 'denied';

export interface BitButlerAPI {
  appPlatform: AppPlatform;
  /** The system shows a message of its own after a copy to the clipboard, as Android 13 does. */
  systemConfirmsCopy: boolean;
  electron: {
    isDev(): Promise<boolean>;
    openExternalUrl(url: string): Promise<void>;
    showOpenDialog(defaultPath?: string): Promise<string>;
    openPath(path: string): Promise<string>;
    showItemInFolder(path: string): Promise<void>;
    getPlatform(): Promise<HostPlatform>;
    checkForUpdate(): Promise<UpdateCheckResponse>;
    setLoginItem(settings: { openAtLogin: boolean }): Promise<void>;
    getDownloadsPath(): Promise<string>;
    quit(): void;
    openLogsFolder(): void;
  };

  updater: {
    getCapability(): Promise<UpdateCapability>;
    updateNow(): Promise<void>;
    cancelDownload(): Promise<void>;
    onEvent(callback: (event: UpdaterEvent) => void): () => void;
  };

  server: {
    list(): Promise<ServerRecord[]>;
    add(server: NewServer): Promise<{ id: string }>;
    update(payload: { id: string; changes: Partial<NewServer> }): Promise<{ updated: boolean }>;
    delete(payload: { id: string }): Promise<{ deleted: boolean }>;
    getById(payload: { id: string }): Promise<ServerRecord | null>;
    getByHost(payload: { host: string }): Promise<ServerRecord | null>;
    setActive(id: string | null): void;
  };

  view: {
    setActive(viewId: string): void;
  };

  qb: BitButlerQbAPI;

  qbPoll: {
    onEvent(callback: (event: QbPollEvent) => void): () => void;
  };

  torrentQueue: {
    enqueue(payload: TorrentAddJobPayload): Promise<{ jobId: string }>;
    list(): Promise<TorrentAddJob[]>;
    retry(jobId: string): Promise<void>;
    dismiss(jobId: string): Promise<void>;
    onUpdate(callback: (job: TorrentAddJob) => void): () => void;
  };

  window: {
    maximize(): Promise<void>;
    unmaximize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    setSize(width: number, height: number): Promise<void>;
    onStateChange: (handler: (payload: WindowState) => void) => () => void;
    setOpenFilesEnabled(enabled: boolean): Promise<{ enabled: boolean }>;
    onOpenFiles(callback: (paths: string[]) => void): () => void;
    drainOpenFiles(): Promise<string[]>;
    onTorrentDrafts(callback: (drafts: TorrentDraft[]) => void): () => void;
    drainOpenTorrents(): Promise<TorrentDraft[]>;
    /**
     * The back button of Android. The handler says whether it closed something; if not, the app goes
     * to the background. Never called on the desktop.
     */
    onBack(handler: () => boolean): () => void;
    /** Links that another app opened or shared. Only on Android. */
    onOpenLinks(callback: (links: string[]) => void): () => void;
    onOpenBbe(callback: (path: string) => void): () => void;
    drainOpenBbe(): Promise<string[]>;
    /** Files dropped on the window; the torrents among them arrive at `onTorrentDrafts`. */
    openDroppedFiles(files: File[]): Promise<void>;
  };

  torrent: {
    parse(payload: TorrentParsePayload): Promise<TorrentDraft>;
    deleteFile(payload: { path: string }): Promise<{ ok: boolean; error?: string }>;
    scanFolder(payload: {
      path: string;
      recursive: boolean;
    }): Promise<{ path: string; relativePath: string }[]>;
  };

  menu: {
    onClick: (handler: (payload: MenuClickPayload) => void) => () => void;
  };

  notification: {
    show(payload: {
      title: string;
      body?: string;
      options?: { silent?: boolean };
    }): Promise<{ ok: boolean; shown?: boolean; error?: string }>;
  };

  log: {
    write(entry: RendererLogEntry): void;
  };

  settings: {
    get(payload: { id: string }): Promise<unknown>;
    upsert(payload: { id: string; value: unknown }): Promise<{ ok: true }>;
    delete(payload: { id: string }): Promise<{ ok: true }>;
  };

  i18n: {
    languageChanged(lang: string): void;
  };

  /**
   * The permission of Android 17 to reach servers on the local network. Always granted elsewhere.
   * `denied` means that Android does not ask again, and only its settings can change it.
   */
  localNetwork: {
    getState(): Promise<LocalNetworkState>;
    /** Asks the user, and resolves with the state after the answer. */
    request(): Promise<LocalNetworkState>;
    /** The page of the app in the settings of Android. */
    openSettings(): Promise<void>;
  };

  config: {
    exportToFile(): Promise<{ canceled: boolean; path?: string }>;
    openPicker(): Promise<string | undefined>;
    read(payload: { path: string }): Promise<BbcMetadata>;
    importFile(payload: BbcImportPayload): Promise<BbcImportResult>;
  };

  export: {
    start(payload: ExportStartPayload): void;
    cancel(): void;
    openBbePicker(): Promise<string | undefined>;
    /** The native save dialog for an archive: the chosen folder and name without `.bbe`. */
    pickSavePath(suggestedName: string): Promise<{ destDir: string; filename: string } | undefined>;
    readBbe(payload: { path: string }): Promise<BbeMetadata>;
    getServerInfo(serverId: string): Promise<BbeServerInfo>;
    saveTorrentFiles(payload: {
      serverId: string;
      items: ExportTorrentFileItem[];
    }): Promise<ExportTorrentFilesResult>;
    importStart(payload: ImportStartPayload): void;
    importCancel(): void;
    onProgress(cb: (e: ExportProgressEvent) => void): () => void;
    onDone(cb: (e: ExportDoneEvent) => void): () => void;
    onError(cb: (e: { message: string }) => void): () => void;
    onImportProgress(cb: (e: ImportProgressEvent) => void): () => void;
    onImportDone(cb: (e: ImportDoneEvent) => void): () => void;
    onImportError(cb: (e: { message: string }) => void): () => void;
  };
}
