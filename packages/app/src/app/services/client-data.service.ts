import { Injectable, inject } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { QbError } from '../models/qb-error.model';
import { QbService } from './qb.service';

/** What qBittorrent keeps for all of its clients together. The size is fixed in its code. */
export const CLIENT_DATA_LIMIT = 1024 * 1024;

/** The official web interface uses the same storage, with a prefix of its own. */
const PREFIX = 'bitbutler_';
/** There while the notes and the saved filters are stored on the server. */
const MARKER = 'store';
/** Raise it when an older BitButler would damage what this one stores. */
const VERSION = 1;

export interface ServerClientData {
  /** Names this stay of the data on the server; null when it is not stored there. */
  id: string | null;
  /** Stored by a newer BitButler, in a way that this one does not know. */
  newer: boolean;
  /** The data of BitButler by key, without the prefix and without the marker. */
  entries: QbClientData;
  /** Everything that was asked for, also of other programs. */
  raw: QbClientData;
}

/** The size as qBittorrent counts it: as compact JSON. */
export function clientDataSize(data: QbClientData): number {
  return new TextEncoder().encode(JSON.stringify(data)).length;
}

/** The part of the server's storage for clients that belongs to BitButler. */
@Injectable({ providedIn: 'root' })
export class ClientDataService {
  private readonly qbService = inject(QbService);
  private readonly translateService = inject(TranslateService);
  private readonly queues = new Map<string, Promise<unknown>>();

  /** A server on which a change met another state of the storage than expected. */
  public readonly outdated$ = new Subject<string>();

  /** Runs the tasks of one server one at a time, so that they do not undo each other. */
  public enqueue<R>(serverId: string, task: () => Promise<R>): Promise<R> {
    const run = (this.queues.get(serverId) ?? Promise.resolve()).then(task);
    this.queues.set(
      serverId,
      run.catch(() => undefined),
    );
    return run;
  }

  /** Throws `UNSUPPORTED` before qBittorrent 5.2. */
  public async load(serverId: string, keys?: string[]): Promise<ServerClientData> {
    const raw = await this.qbService.clientData.load(
      serverId,
      keys && [MARKER, ...keys].map((key) => PREFIX + key),
    );
    const { [MARKER]: marker, ...entries } = Object.fromEntries(
      Object.entries(raw)
        .filter(([key]) => key.startsWith(PREFIX))
        .map(([key, value]) => [key.slice(PREFIX.length), value]),
    );
    const { id, version } = (marker ?? {}) as { id?: unknown; version?: unknown };
    const newer = typeof version === 'number' && version > VERSION;
    return { id: typeof id === 'string' && !newer ? id : null, newer, entries, raw };
  }

  /** Stores the values by key without the prefix; null deletes one. */
  public async store(serverId: string, changes: QbClientData): Promise<void> {
    if (Object.keys(changes).length === 0) return;
    const prefixed = Object.entries(changes).map(([key, value]) => [PREFIX + key, value]);
    try {
      await this.qbService.clientData.store(serverId, Object.fromEntries(prefixed));
    } catch (error) {
      if (error instanceof QbError && error.code === 'CONFLICT') throw this.full();
      throw error;
    }
  }

  public mark(serverId: string, id: string | null): Promise<void> {
    return this.store(serverId, { [MARKER]: id && { id, version: VERSION } });
  }

  /** Throws if `changes` would not fit next to `raw`. */
  public assertFits(raw: QbClientData, changes: QbClientData): void {
    const next: QbClientData = { ...raw };
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) delete next[PREFIX + key];
      else next[PREFIX + key] = value;
    }
    // The marker comes on top.
    if (clientDataSize(next) + 100 > CLIENT_DATA_LIMIT) throw this.full();
  }

  private full(): QbError {
    return new QbError('CONFLICT', this.translateService.instant('services.client-data.full'));
  }
}
