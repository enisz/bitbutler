import { Injectable, OnDestroy, signal } from '@angular/core';
import { toSeconds } from './server-log.model';

export const LOG_POLL_MS = 5000;
/** What qBittorrent itself keeps. */
export const LOG_MAX_ENTRIES = 20000;

export type LogStatus = 'loading' | 'ready' | 'error';

/** What the entries of both logs of qBittorrent have. */
export interface LogItem {
  id: number;
  timestamp: number;
}

/** Loads a log of one server and follows it while started. */
@Injectable()
export abstract class LogDataService<E extends LogItem> implements OnDestroy {
  private readonly _entries = signal<E[]>([]);
  private readonly _status = signal<LogStatus>('loading');
  /** Newest first. */
  public readonly entries = this._entries.asReadonly();
  public readonly status = this._status.asReadonly();
  private readonly _refreshing = signal(false);
  public readonly refreshing = this._refreshing.asReadonly();

  private serverId: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  // Each start and stop makes the answers still on their way stale.
  private run = 0;

  public start(serverId: string): void {
    this.stop();
    if (serverId !== this.serverId) {
      this.serverId = serverId;
      this._entries.set([]);
      this._status.set('loading');
    }
    void this.poll(serverId, this.run);
  }

  public stop(): void {
    this.run++;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  public retry(): void {
    if (!this.serverId) return;
    this._status.set('loading');
    this.start(this.serverId);
  }

  /** Loads the whole log again on request: unlike the polling, a failure is reported in a toast. */
  public async refresh(): Promise<void> {
    const serverId = this.serverId;
    if (!serverId || this._refreshing()) return;
    this.stop();
    const run = this.run;
    this._refreshing.set(true);
    try {
      const all = await this.load(serverId, undefined, false);
      if (run === this.run) {
        this._entries.set(all);
        this._status.set('ready');
      }
    } catch (error: unknown) {
      console.warn(LogDataService.name, 'refresh', 'Failed to load the server log', error);
    } finally {
      this._refreshing.set(false);
      if (run === this.run) this.schedule(serverId, run);
    }
  }

  /** Asks qBittorrent for the entries after the last known one, or for all of them. */
  protected abstract request(
    serverId: string,
    options: { last_known_id: number } | undefined,
    callOptions: { suppressErrors: boolean },
  ): Promise<E[]>;

  /** What tells two entries with the same id and time apart. */
  protected abstract contentOf(entry: E): string;

  public ngOnDestroy(): void {
    this.stop();
  }

  private async poll(serverId: string, run: number): Promise<void> {
    try {
      if (!document.hidden || this._status() !== 'ready') await this.fetch(serverId, run);
      if (run === this.run) this._status.set('ready');
    } catch (error: unknown) {
      if (run !== this.run) return;
      console.warn(LogDataService.name, 'poll', 'Failed to load the server log', error);
      // What is on screen stays there; only a list that never loaded turns into an error.
      if (this._entries().length === 0) this._status.set('error');
    }
    if (run === this.run) this.schedule(serverId, run);
  }

  private schedule(serverId: string, run: number): void {
    this.timer = setTimeout(() => void this.poll(serverId, run), LOG_POLL_MS);
  }

  // Asks for the newest known entry again: if it is not in the answer, qBittorrent was restarted
  // and counts from zero, so the whole log is loaded anew.
  private async fetch(serverId: string, run: number): Promise<void> {
    const newest = this._entries()[0];
    const chunk = await this.load(serverId, newest ? newest.id - 1 : undefined);
    if (run !== this.run) return;

    if (!newest) {
      if (chunk.length > 0) this._entries.set(chunk);
      return;
    }
    const known = chunk.some(
      (entry) =>
        entry.id === newest.id &&
        entry.timestamp === newest.timestamp &&
        this.contentOf(entry) === this.contentOf(newest),
    );
    if (known) {
      const added = chunk.filter((entry) => entry.id > newest.id);
      if (added.length > 0) {
        this._entries.update((entries) => [...added, ...entries].slice(0, LOG_MAX_ENTRIES));
      }
      return;
    }
    const all = await this.load(serverId);
    if (run === this.run) this._entries.set(all);
  }

  private async load(serverId: string, lastKnownId?: number, suppressErrors = true): Promise<E[]> {
    const entries = await this.request(
      serverId,
      lastKnownId === undefined ? undefined : { last_known_id: lastKnownId },
      { suppressErrors },
    );
    return entries
      .map((entry) => ({ ...entry, timestamp: toSeconds(entry.timestamp) }))
      .sort((a, b) => b.id - a.id);
  }
}
