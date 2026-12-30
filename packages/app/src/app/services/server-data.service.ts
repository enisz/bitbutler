import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';

/**
 * What the user wrote for one server, stored on this device. The rows are named in
 * `packages/core/src/server-data.ts`, which deletes them with their server.
 */
@Injectable()
export abstract class ServerDataService<T> {
  /** The first part of the name of the settings row. */
  protected abstract readonly SERVICE: string;
  /** The stored value, whatever its state, as data. */
  protected abstract parse(stored: unknown): T;
  protected abstract serialize(data: T): object;

  private readonly settings = inject(SettingsService);
  protected readonly serverStore = inject(ServerStoreService);

  private readonly loaded = signal<{ serverId: string; data: T } | null>(null);
  private queue: Promise<unknown> = Promise.resolve();

  /** The data of the current server; null until it is loaded. */
  protected readonly data = computed<T | null>(() => {
    const loaded = this.loaded();
    return loaded?.serverId === this.serverStore.currentServerId() ? loaded.data : null;
  });

  constructor() {
    effect(() => {
      const serverId = this.serverStore.currentServerId();
      if (!serverId) return;
      this.enqueue(async () => this.publish(serverId, await this.read(serverId))).catch(
        (error: unknown) => console.error(this.SERVICE, 'load', error),
      );
    });
  }

  /**
   * Read-modify-write, one at a time, for the server the change was made on. Return null from
   * `mutate` to leave the data alone.
   */
  protected change(
    mutate: (data: T) => T | null,
    serverId = this.serverStore.currentServerId(),
  ): Promise<void> {
    if (!serverId) return Promise.resolve();
    return this.enqueue(async () => {
      const next = mutate(await this.read(serverId));
      if (next === null) return;
      await this.settings.set(this.settingsId(serverId), this.serialize(next));
      this.publish(serverId, next);
    });
  }

  private publish(serverId: string, data: T): void {
    if (serverId === this.serverStore.currentServerId()) this.loaded.set({ serverId, data });
  }

  private async read(serverId: string): Promise<T> {
    return this.parse(await this.settings.get(this.settingsId(serverId)));
  }

  private settingsId(serverId: string): string {
    return `${this.SERVICE}.${serverId}`;
  }

  private enqueue<R>(task: () => Promise<R>): Promise<R> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }
}
