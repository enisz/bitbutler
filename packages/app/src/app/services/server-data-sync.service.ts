import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import { QbError } from '../models/qb-error.model';
import {
  CLIENT_DATA_LIMIT,
  ClientDataService,
  type ServerClientData,
  clientDataSize,
} from './client-data.service';
import { LabelColorsService } from './label-colors.service';
import { SavedFiltersService } from './saved-filters.service';
import { entryChanges } from './server-data.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';
import { TorrentNotesService } from './torrent-notes.service';

/** How often the changes of other devices are looked for. */
export const SYNC_INTERVAL_MS = 5 * 60 * 1000;
/** Coming back to the window does not ask the server again within this time. */
const FOCUS_INTERVAL_MS = 30 * 1000;

/** The sizes in bytes. */
export interface ServerDataUsage {
  notes: number;
  filters: number;
  colors: number;
  other: number;
  total: number;
  free: number;
}

export interface ServerDataState {
  /**
   * `newer`: another device has a newer BitButler, which stores the data in another way.
   * `failed`: the server could not be asked.
   */
  kind: 'local' | 'shared' | 'unsupported' | 'newer' | 'failed';
  usage: ServerDataUsage | null;
}

/**
 * Keeps the notes, the saved filters and the colors the same as on the server, if they are stored there. That
 * belongs to the server, not to this device: a marker on the server says so to every device.
 */
@Injectable({ providedIn: 'root' })
export class ServerDataSyncService {
  private readonly clientData = inject(ClientDataService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly notes = inject(TorrentNotesService);
  private readonly filters = inject(SavedFiltersService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly services = [this.notes, this.filters, inject(LabelColorsService)];

  private readonly known = signal<{ serverId: string; state: ServerDataState } | null>(null);
  private lastReload = 0;
  private fullReported = false;

  /** Of the server that is signed in to; null until the server has answered. */
  public readonly state = computed<ServerDataState | null>(() => {
    const known = this.known();
    return known && known.serverId === this.serverStore.signedInServerId() ? known.state : null;
  });

  private readonly _connected = effect(() => {
    const serverId = this.serverStore.signedInServerId();
    this.fullReported = false;
    if (!serverId) this.known.set(null);
    else untracked(() => void this.reload(serverId));
  });

  public start(): void {
    this.clientData.outdated$.subscribe((serverId) => void this.reload(serverId));
    const refresh = (after: number) => {
      const due = Date.now() - this.lastReload >= after;
      if (due && document.visibilityState === 'visible') void this.reload();
    };
    window.addEventListener('focus', () => refresh(FOCUS_INTERVAL_MS));
    document.addEventListener('visibilitychange', () => refresh(FOCUS_INTERVAL_MS));
    setInterval(() => refresh(0), SYNC_INTERVAL_MS);
  }

  /** Looks at the server and takes over what is there. Never throws. */
  public async reload(serverId = this.serverStore.signedInServerId()): Promise<void> {
    if (!serverId) return;
    this.lastReload = Date.now();
    try {
      await this.clientData.enqueue(serverId, async () =>
        this.follow(serverId, await this.look(serverId)),
      );
    } catch (error) {
      console.error(ServerDataSyncService.name, 'reload', error);
      if (error instanceof QbError && error.code === 'CONFLICT' && !this.fullReported) {
        this.fullReported = true;
        this.toastService.danger(error.message, this.text('merge-failed-title'));
      }
      if (this.known()?.serverId !== serverId)
        this.publish(serverId, { kind: 'failed', usage: null });
    }
  }

  /** Moves the data to the server, for all devices. */
  public enable(): Promise<void> {
    return this.switchTo(async (serverId) => {
      const server = await this.look(serverId);
      // Another device was faster, or uses a version that this one must not overwrite.
      if (server.id !== null || server.newer) return this.follow(serverId, server);

      const local = await Promise.all(
        this.services.map((service) => service.localEntries(serverId)),
      );
      // Also clears what an interrupted `disable()` left there.
      const changes = entryChanges(server.entries, Object.assign({}, ...local) as QbClientData);
      this.clientData.assertFits(server.raw, changes);
      await this.clientData.store(serverId, changes);
      const id = crypto.randomUUID();
      await this.clientData.mark(serverId, id);
      for (const service of this.services) await service.adopt(serverId, id);
      await this.follow(serverId, await this.look(serverId));
    });
  }

  /** Deletes the data from the server. Every device keeps the copy it has. */
  public disable(): Promise<void> {
    return this.switchTo(async (serverId) => {
      const server = await this.look(serverId);
      await this.follow(serverId, server);
      if (server.id === null) return;
      // The marker first: without it no device takes the missing data for deleted.
      await this.clientData.mark(serverId, null);
      const { entries } = await this.clientData.load(serverId);
      await this.clientData.store(serverId, entryChanges(entries, {}));
      await this.follow(serverId, await this.look(serverId));
    });
  }

  private async switchTo(task: (serverId: string) => Promise<void>): Promise<void> {
    const serverId = this.serverStore.signedInServerId();
    if (!serverId) return;
    try {
      await this.clientData.enqueue(serverId, () => task(serverId));
    } catch (error) {
      // It may have been done in part.
      void this.reload(serverId);
      throw error;
    }
  }

  /** An older qBittorrent is a server without the data, also when it had them before. */
  private async look(serverId: string): Promise<ServerClientData & { supported: boolean }> {
    try {
      return { ...(await this.clientData.load(serverId)), supported: true };
    } catch (error) {
      if (!(error instanceof QbError) || error.code !== 'UNSUPPORTED') throw error;
      return { id: null, newer: false, entries: {}, raw: {}, supported: false };
    }
  }

  private async follow(
    serverId: string,
    server: ServerClientData & { supported: boolean },
  ): Promise<void> {
    const kind = !server.supported
      ? 'unsupported'
      : server.newer
        ? 'newer'
        : server.id === null
          ? 'local'
          : 'shared';
    this.publish(serverId, { kind, usage: kind === 'shared' ? usageOf(server) : null });

    let merged = false;
    for (const service of this.services)
      merged = (await service.follow(serverId, server)) || merged;
    if (!merged) return;
    // The merge may have added to what is there.
    this.publish(serverId, { kind, usage: usageOf(await this.clientData.load(serverId)) });
    this.toastService.info(this.text('merged-message'), this.text('merged-title'));
  }

  private publish(serverId: string, state: ServerDataState): void {
    if (serverId === this.serverStore.signedInServerId()) this.known.set({ serverId, state });
  }

  private text(key: string): string {
    return this.translateService.instant(`services.client-data.${key}`);
  }
}

function usageOf({ raw, entries }: ServerClientData): ServerDataUsage {
  const size = (wanted: (key: string) => boolean, of: QbClientData) => {
    const part = Object.fromEntries(Object.entries(of).filter(([key]) => wanted(key)));
    return Object.keys(part).length === 0 ? 0 : clientDataSize(part);
  };
  const total = clientDataSize(raw);
  return {
    notes: size((key) => key.startsWith('note_'), entries),
    filters: size((key) => key === 'filters', entries),
    colors: size((key) => key.startsWith('color_'), entries),
    other: size((key) => !key.startsWith('bitbutler_'), raw),
    total,
    free: Math.max(0, CLIENT_DATA_LIMIT - total),
  };
}
