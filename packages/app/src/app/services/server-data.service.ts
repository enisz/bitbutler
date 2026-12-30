import { Injectable, computed, effect, inject, signal } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import { QbError } from '../models/qb-error.model';
import { ClientDataService, type ServerClientData } from './client-data.service';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';

interface Row<T> {
  data: T;
  /**
   * The stay on the server (`ServerClientData.id`) whose copy the row is. Importing a configuration
   * leaves it out, and what was imported is then merged into the data on the server.
   */
  sharedId: string | null;
}

/** What to store on the server to get from one state to the other. */
export function entryChanges(from: QbClientData, to: QbClientData): QbClientData {
  const changes: QbClientData = {};
  for (const key of Object.keys(from)) if (!(key in to)) changes[key] = null;
  for (const [key, value] of Object.entries(to)) {
    if (JSON.stringify(from[key]) !== JSON.stringify(value)) changes[key] = value;
  }
  return changes;
}

/**
 * What the user wrote for one server. It is always stored on this device, in the rows named in
 * `packages/core/src/server-data.ts`, which are deleted with their server. While the data is kept
 * on the server too (`ServerDataSyncService`), a change goes there first and the row is a copy.
 */
@Injectable()
export abstract class ServerDataService<T> {
  /** The first part of the name of the settings row. */
  protected abstract readonly SERVICE: string;
  /** The stored value, whatever its state, as data. */
  protected abstract parse(stored: unknown): T;
  protected abstract serialize(data: T): object;
  /** Of what both sides have, the newer one. */
  protected abstract merge(local: T, remote: T): T;
  /** The data by its keys on the server. What two devices may change at the same time gets two. */
  public abstract toEntries(data: T): QbClientData;
  /** Ignores the keys of others. */
  protected abstract fromEntries(entries: QbClientData): T;

  private readonly settings = inject(SettingsService);
  private readonly clientData = inject(ClientDataService);
  protected readonly serverStore = inject(ServerStoreService);

  private readonly loaded = signal<{ serverId: string; data: T } | null>(null);

  /** The data of the current server; null until it is loaded. */
  protected readonly data = computed<T | null>(() => {
    const loaded = this.loaded();
    return loaded?.serverId === this.serverStore.currentServerId() ? loaded.data : null;
  });

  constructor() {
    effect(() => {
      const serverId = this.serverStore.currentServerId();
      if (!serverId) return;
      // Not queued: the copy on this device is shown while the server is being asked.
      this.read(serverId)
        .then(({ data }) => {
          if (this.loaded()?.serverId !== serverId) this.publish(serverId, data);
        })
        .catch((error: unknown) => console.error(this.SERVICE, 'load', error));
    });
  }

  /** What this device has, as it would be on the server. */
  public async localEntries(serverId: string): Promise<QbClientData> {
    return this.toEntries((await this.read(serverId)).data);
  }

  /**
   * Takes over the state of the server. The first time what this device has is merged into it, and
   * the result is true. After that the server is right: what is gone from it was deleted.
   */
  public async follow(serverId: string, { id, entries }: ServerClientData): Promise<boolean> {
    const row = await this.read(serverId);
    if (id === null) {
      if (row.sharedId !== null) await this.write(serverId, { ...row, sharedId: null });
      return false;
    }
    const remote = this.fromEntries(entries);
    if (row.sharedId === id) {
      const same =
        JSON.stringify(this.serialize(row.data)) === JSON.stringify(this.serialize(remote));
      if (!same) await this.write(serverId, { data: remote, sharedId: id });
      return false;
    }
    const data = this.merge(row.data, remote);
    await this.clientData.store(
      serverId,
      entryChanges(this.toEntries(remote), this.toEntries(data)),
    );
    await this.write(serverId, { data, sharedId: id });
    return true;
  }

  /** The server has exactly what this device has. */
  public async adopt(serverId: string, id: string): Promise<void> {
    await this.write(serverId, { ...(await this.read(serverId)), sharedId: id });
  }

  /**
   * Read-modify-write, one at a time, for the server the change was made on. Return null from
   * `mutate` to leave the data alone. It may run twice: on the copy of this device, and on what the
   * server has by now.
   */
  protected change(
    mutate: (data: T) => T | null,
    serverId = this.serverStore.currentServerId(),
  ): Promise<void> {
    if (!serverId) return Promise.resolve();
    return this.clientData.enqueue(serverId, async () => {
      const row = await this.read(serverId);
      const next = mutate(row.data);
      if (next === null) return;
      if (row.sharedId === null || !(await this.changeShared(serverId, row, next, mutate))) {
        await this.write(serverId, { data: next, sharedId: null });
      }
    });
  }

  /** False when the data is no longer on the server, or not the same that this device knows. */
  private async changeShared(
    serverId: string,
    row: Row<T>,
    wanted: T,
    mutate: (data: T) => T | null,
  ): Promise<boolean> {
    const known = this.toEntries(row.data);
    const keys = Object.keys(entryChanges(known, this.toEntries(wanted)));
    const server = await this.clientData.load(serverId, keys).catch((error: unknown) => {
      if (error instanceof QbError && error.code === 'UNSUPPORTED') return null;
      throw error;
    });
    if (server?.id !== row.sharedId) {
      this.clientData.outdated$.next(serverId);
      return false;
    }

    // Another device may have changed or deleted the same entries.
    const fresh = Object.fromEntries(Object.entries(known).filter(([key]) => !keys.includes(key)));
    const base = this.fromEntries({ ...fresh, ...server.entries });
    const next = mutate(base) ?? base;
    await this.clientData.store(serverId, entryChanges(this.toEntries(base), this.toEntries(next)));
    await this.write(serverId, { data: next, sharedId: row.sharedId });
    return true;
  }

  private publish(serverId: string, data: T): void {
    if (serverId === this.serverStore.currentServerId()) this.loaded.set({ serverId, data });
  }

  private async read(serverId: string): Promise<Row<T>> {
    const stored = await this.settings.get<{ sharedId?: unknown }>(this.settingsId(serverId));
    const sharedId = stored?.sharedId;
    return { data: this.parse(stored), sharedId: typeof sharedId === 'string' ? sharedId : null };
  }

  private async write(serverId: string, { data, sharedId }: Row<T>): Promise<void> {
    const value = this.serialize(data);
    await this.settings.set(this.settingsId(serverId), sharedId ? { ...value, sharedId } : value);
    this.publish(serverId, data);
  }

  private settingsId(serverId: string): string {
    return `${this.SERVICE}.${serverId}`;
  }
}
