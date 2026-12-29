import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { QbError } from '../../models/qb-error.model';
import { QbService } from '../../services/qb.service';
import { FileTypeTotals, addFiles, emptyTotals } from '../../utils/file-types';

const PARALLEL = 4;

/**
 * Adds up the files of torrents by type. qBittorrent returns the files of one torrent per request,
 * so this can take a while: the totals so far are there meanwhile. Provided by the dialog; closing
 * it stops the requests.
 */
@Injectable()
export class FileTypesService {
  private readonly qbService = inject(QbService);

  private serverId = '';
  private pending: string[] = [];
  private destroyed = false;
  private failed = false;

  private readonly _status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly _total = signal(0);
  private readonly _done = signal(0);
  private readonly _totals = signal<FileTypeTotals>(emptyTotals());
  private readonly _error = signal('');

  readonly status = this._status.asReadonly();
  readonly total = this._total.asReadonly();
  readonly done = this._done.asReadonly();
  readonly totals = this._totals.asReadonly();
  readonly error = this._error.asReadonly();
  readonly percent = computed(() => (this.total() ? (this.done() / this.total()) * 100 : 0));

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
  }

  /** Does nothing after the first call. */
  start(serverId: string, hashes: readonly string[]): void {
    if (this.status() !== 'idle') return;
    this.serverId = serverId;
    this.pending = [...hashes].reverse();
    this._total.set(hashes.length);
    void this.run();
  }

  /** Goes on with the torrents that are still missing. */
  retry(): void {
    if (this.status() === 'error') void this.run();
  }

  private async run(): Promise<void> {
    this.failed = false;
    this._status.set('loading');
    await Promise.all(Array.from({ length: PARALLEL }, () => this.work()));
    if (!this.destroyed) this._status.set(this.failed ? 'error' : 'ready');
  }

  private async work(): Promise<void> {
    while (!this.destroyed && !this.failed) {
      const hash = this.pending.pop();
      if (hash === undefined) return;
      try {
        const files = await this.qbService.torrents.files(this.serverId, hash, {
          suppressErrors: true,
        });
        if (this.destroyed) return;
        this._totals.update((totals) => addFiles(totals, files));
      } catch (error) {
        // Deleted in the meantime: it has no files to count.
        if (!(error instanceof QbError && error.code === 'NOT_FOUND')) {
          this.pending.push(hash);
          this.failed = true;
          this._error.set(error instanceof Error ? error.message : String(error));
          return;
        }
      }
      this._done.update((done) => done + 1);
    }
  }
}
