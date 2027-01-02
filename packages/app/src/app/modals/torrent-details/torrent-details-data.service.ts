import { DestroyRef, Injectable, Signal, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TorrentFileEntry } from '@bitbutler/shared';
import {
  BehaviorSubject,
  EMPTY,
  Observable,
  Subject,
  from,
  switchMap,
  take,
  takeUntil,
  tap,
  timer,
} from 'rxjs';
import {
  QbLogEntry,
  QbLogMessageType,
  QbTorrentProperties,
  QbTorrentTracker,
  QbWebSeed,
} from '../../models/qbittorrent.model';
import {
  QbTorrentContent,
  QbTorrentPeer,
  QbTorrentPeersResponse,
  Torrent,
} from '../../models/torrent.model';
import { PathService } from '../../services/path.service';
import { QbPollingService } from '../../services/qb-polling.service';
import { QbService } from '../../services/qb.service';
import { ServerSettingsService } from '../../services/server-settings.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { PieceFile, toPieceFiles } from '../../utils/pieces';
import { TorrentDetailTabId } from './torrent-details.interface';

/** How long after a change a list is read again: the server applies the change after its answer. */
const SETTLE_MS = 1000;

export interface MergedTorrent {
  data: Torrent;
  properties: QbTorrentProperties;
}

/** What came of looking for the reason of an error in the log; `none` until the log was read. */
export type ErrorLogStatus = 'none' | 'found' | 'not-found' | 'failed';

/** Arbitrary per-open context passed to the modal (e.g. to request a specific tab behavior). */
export type TorrentDetailsContext = Record<string, unknown>;

@Injectable()
export class TorrentDetailsDataService {
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly serverSettingsService = inject(ServerSettingsService);
  private readonly polling = inject(QbPollingService);
  private readonly pathService = inject(PathService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly hashSignal = signal('');
  private readonly contextSignal = signal<TorrentDetailsContext>({});

  public readonly activeTabId = signal<TorrentDetailTabId>('general');
  public readonly properties = signal<QbTorrentProperties | null>(null);
  /** The state of every piece; empty until it is known. */
  public readonly pieces = signal<readonly number[]>([]);
  public readonly pieceFiles = signal<readonly PieceFile[]>([]);
  private piecesKey = '';
  private piecesLoading = false;
  public readonly trackers = signal<QbTorrentTracker[]>([]);
  public readonly trackersLoading = signal(true);
  private trackersRequest = 0;
  private trackersTimer?: ReturnType<typeof setTimeout>;
  public readonly webSeeds = signal<QbWebSeed[]>([]);
  public readonly webSeedsEditable = signal(false);
  public readonly webSeedsStatus = signal<'loading' | 'ready' | 'error'>('loading');
  public readonly webSeedsError = signal('');
  private webSeedsRequest = 0;
  private webSeedsTimer?: ReturnType<typeof setTimeout>;
  public readonly peers = signal<QbTorrentPeer[]>([]);
  public readonly peersLoading = signal(true);
  public readonly content = signal<TorrentFileEntry[]>([]);
  public readonly contentLoading = signal(true);
  public readonly localPath = signal<string | null>(null);
  public readonly singleFile = signal(false);
  public readonly errorLog = signal<QbLogEntry | null>(null);
  public readonly errorLogStatus = signal<ErrorLogStatus>('none');
  private errorLogRequest = 0;
  public readonly localTorrentData = signal<Torrent | null>(null);
  private readonly peerMap = new Map<string, QbTorrentPeer>();

  private readonly destroyed$ = new Subject<void>();

  public readonly torrent: Signal<MergedTorrent | null> = computed(() => {
    const data =
      this.localTorrentData() ?? this.torrentStoreService.torrentsMap().get(this.hashSignal());
    const properties = this.properties();
    return !data || !properties ? null : { data, properties };
  });

  private readonly activeTabId$ = new BehaviorSubject<TorrentDetailTabId>('general');

  constructor() {
    this.activeTabId$
      .pipe(
        switchMap((id) => (id === 'general' ? this.propertiesPoll$() : EMPTY)),
        takeUntil(this.destroyed$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.activeTabId$
      .pipe(
        switchMap((id) => (id === 'trackers' ? from(this.fetchTrackers()) : EMPTY)),
        takeUntil(this.destroyed$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.activeTabId$
      .pipe(
        switchMap((id) => (id === 'peers' ? this.peersPoll$() : EMPTY)),
        takeUntil(this.destroyed$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    this.activeTabId$
      .pipe(
        switchMap((id) => (id === 'http-sources' ? from(this.fetchWebSeeds()) : EMPTY)),
        takeUntil(this.destroyed$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.webSeedsTimer);
      clearTimeout(this.trackersTimer);
    });

    this.activeTabId$
      .pipe(
        switchMap((id) => (id === 'content' ? this.contentPoll$() : EMPTY)),
        takeUntil(this.destroyed$),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    let isResolvingLocalPath = false;
    let isLocalPathResolved = false;
    const localPathEffectRef = effect(async () => {
      const remotePath = this.torrent()?.data?.content_path;

      if (isLocalPathResolved) {
        localPathEffectRef.destroy();
        return;
      }

      if (!remotePath || isResolvingLocalPath) return;

      isResolvingLocalPath = true;
      this.localPath.set(await this.pathService.resolveLocalPath(remotePath));
      isLocalPathResolved = true;
      localPathEffectRef.destroy();
    });

    let hasAttemptedErrorLogFetch = false;
    effect(async () => {
      const entry = this.torrentStoreService.torrentsMap().get(this.hashSignal());
      const state = entry?.state;
      const name = entry?.name;
      const serverId = this.serverStoreService.currentServerId();

      if (state !== 'error') {
        hasAttemptedErrorLogFetch = false;
        this.errorLogRequest++;
        this.errorLog.set(null);
        this.errorLogStatus.set('none');
        return;
      }

      if (hasAttemptedErrorLogFetch || !serverId || !name) return;
      hasAttemptedErrorLogFetch = true;
      const request = ++this.errorLogRequest;

      try {
        const entries = await this.qbService.log.main(serverId, {
          normal: false,
          info: false,
          warning: true,
          critical: true,
        });

        // The torrent left the error state while the log was loading.
        if (request !== this.errorLogRequest) return;

        const matches = entries.filter(
          (e) =>
            (e.type === QbLogMessageType.Warning || e.type === QbLogMessageType.Critical) &&
            e.message.includes(name),
        );

        if (matches.length > 0) {
          this.errorLog.set(matches.reduce((a, b) => (b.id > a.id ? b : a)));
        }
        this.errorLogStatus.set(matches.length > 0 ? 'found' : 'not-found');
      } catch (error: unknown) {
        console.error(
          TorrentDetailsDataService.name,
          'errorLog effect',
          'Failed to fetch log entries',
          error,
        );
        if (request === this.errorLogRequest) this.errorLogStatus.set('failed');
      }
    });
  }

  private propertiesPoll$() {
    return timer(0, 2000).pipe(
      switchMap(() =>
        this.polling.isPaused$.pipe(
          take(1),
          switchMap((isPaused) => {
            if (!isPaused) this.localTorrentData.set(null);
            return from(
              Promise.all([
                this.fetchProperties(),
                isPaused ? this.fetchTorrentInfo() : Promise.resolve(),
              ]).then(() => this.fetchPieces()),
            );
          }),
        ),
      ),
    );
  }

  private async fetchProperties(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    try {
      this.properties.set(await this.qbService.torrents.properties(serverId, hash));
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchProperties',
        'Failed to fetch torrent properties!',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  /** Asks for the pieces again only when they can have changed: there can be tens of thousands. */
  private async fetchPieces(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    const torrent = this.torrent();
    if (!serverId || !torrent || this.piecesLoading) return;

    const { pieces_have: have, pieces_num: count } = torrent.properties;
    // A magnet link without its metadata has no pieces yet.
    if (!(count > 0)) return;
    const live = have < count && torrent.data.dlspeed > 0;
    const key = `${have}/${count}/${live}`;
    if (key === this.piecesKey && !live) return;

    this.piecesLoading = true;
    try {
      this.pieces.set(
        await this.qbService.torrents.pieceStates(serverId, hash, { suppressErrors: true }),
      );
      this.piecesKey = key;
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchPieces',
        'Failed to fetch the pieces of the torrent!',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      this.piecesLoading = false;
    }
  }

  /** Which piece belongs to which file. The map also works without it. */
  public async fetchPieceFiles(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    try {
      this.pieceFiles.set(
        toPieceFiles(await this.qbService.torrents.files(serverId, hash, { suppressErrors: true })),
      );
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchPieceFiles',
        'Failed to fetch the files of the torrent!',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  private async fetchTorrentInfo(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    try {
      const torrent = await this.qbService.torrents.info(serverId, hash);
      if (torrent) this.localTorrentData.set(torrent);
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchTorrentInfo',
        'Failed to fetch torrent info!',
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  private async fetchTrackers(quiet = false): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    // The list stays while it is read again after a change.
    if (!quiet) this.trackersLoading.set(true);
    const request = ++this.trackersRequest;
    try {
      const trackers = await this.qbService.torrents.trackers(serverId, hash);
      if (request === this.trackersRequest) this.trackers.set(trackers);
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchTrackers',
        'Failed to fetch torrent trackers!',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      this.trackersLoading.set(false);
    }
  }

  /** Reads the trackers after a change, now and once more when the server has applied it. */
  public trackersChanged(): void {
    clearTimeout(this.trackersTimer);
    void this.fetchTrackers(true);
    this.trackersTimer = setTimeout(() => void this.fetchTrackers(true), SETTLE_MS);
  }

  public async fetchWebSeeds(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    // The list stays while it is read again; only the first time and after an error is it loading.
    if (this.webSeedsStatus() === 'error') this.webSeedsStatus.set('loading');
    const request = ++this.webSeedsRequest;
    try {
      const { seeds, editable } = await this.qbService.torrents.webseeds(serverId, hash, {
        suppressErrors: true,
      });
      if (request !== this.webSeedsRequest) return;
      this.webSeeds.set(seeds);
      this.webSeedsEditable.set(editable);
      this.webSeedsStatus.set('ready');
    } catch (e: unknown) {
      if (request !== this.webSeedsRequest) return;
      this.webSeedsError.set(e instanceof Error ? e.message : String(e));
      this.webSeedsStatus.set('error');
    }
  }

  /** Reads the HTTP sources after a change, now and once more when the server has applied it. */
  public webSeedsChanged(): void {
    clearTimeout(this.webSeedsTimer);
    void this.fetchWebSeeds();
    this.webSeedsTimer = setTimeout(() => void this.fetchWebSeeds(), SETTLE_MS);
  }

  public init(hash: string, context: TorrentDetailsContext): void {
    this.hashSignal.set(hash);
    this.contextSignal.set(context);

    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;

    this.qbService.torrents
      .files(serverId, hash)
      .then((content) => this.singleFile.set(content.length === 1))
      .catch((e: unknown) =>
        console.error(
          TorrentDetailsDataService.name,
          'init',
          'Failed to fetch torrent files for singleFile',
          e instanceof Error ? e.message : String(e),
        ),
      );
  }

  public hash(): string {
    return this.hashSignal();
  }

  public context(): TorrentDetailsContext {
    return this.contextSignal();
  }

  public selectTab(id: TorrentDetailTabId): void {
    this.activeTabId.set(id);
    this.activeTabId$.next(id);
  }

  public stopAll(): void {
    clearTimeout(this.trackersTimer);
    clearTimeout(this.webSeedsTimer);
    this.destroyed$.next();
    this.localTorrentData.set(null);
  }

  private peersPoll$(): Observable<QbTorrentPeersResponse> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();

    this.peerMap.clear();
    this.peers.set([]);
    this.peersLoading.set(true);

    if (!serverId || !hash) {
      this.peersLoading.set(false);
      return EMPTY;
    }

    return this.polling.startPeersPolling(serverId, hash).pipe(
      tap({
        next: (patch: QbTorrentPeersResponse) => {
          this.applyPeersPatch(patch);
          this.peers.set(Array.from(this.peerMap.values()));
          this.peersLoading.set(false);
        },
        error: () => this.peersLoading.set(false),
      }),
    );
  }

  private applyPeersPatch(patch: QbTorrentPeersResponse): void {
    if (patch.full_update) this.peerMap.clear();

    if (patch.peers_removed?.length) {
      for (const id of patch.peers_removed) this.peerMap.delete(id);
    }

    if (!patch.peers) return;

    // qBittorrent's sync API only sends the fields that changed on incremental
    // (rid > 0) updates, so an entry here may be missing properties present on
    // a prior full_update - the declared response type overstates completeness.
    for (const [id, update] of Object.entries(patch.peers) as [string, Partial<QbTorrentPeer>][]) {
      const prev = this.peerMap.get(id);

      let ip = update.ip ?? prev?.ip;
      let port = update.port ?? prev?.port;

      if (!ip || port == null) {
        const lastColon = id.lastIndexOf(':');
        if (lastColon > 0) {
          ip ??= id.slice(0, lastColon);
          const p = Number(id.slice(lastColon + 1));
          if (Number.isFinite(p)) port ??= p;
        }
      }

      this.peerMap.set(id, {
        ...(prev ?? {}),
        ...update,
        ...(ip ? { ip } : {}),
        ...(port != null ? { port } : {}),
      } as QbTorrentPeer);
    }
  }

  private contentPoll$() {
    return from(this.serverSettingsService.load()).pipe(
      switchMap((settings) => timer(0, settings.polling.foreground)),
      switchMap(() => from(this.fetchContent())),
    );
  }

  private async fetchContent(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    const hash = this.hashSignal();
    if (!serverId || !hash) return;

    try {
      const files = await this.qbService.torrents.files(serverId, hash);
      this.content.set(
        files.map((c: QbTorrentContent) => ({
          length: c.size,
          path: c.name,
          priority: c.priority,
          progress: c.progress,
          index: c.index,
        })),
      );
    } catch (e: unknown) {
      console.error(
        TorrentDetailsDataService.name,
        'fetchContent',
        'Failed to load torrent contents',
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      this.contentLoading.set(false);
    }
  }

  public setContent(files: TorrentFileEntry[]): void {
    this.content.set(files);
  }
}
