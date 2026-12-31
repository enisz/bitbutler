import { Injectable, inject, signal } from '@angular/core';
import type { TorrentDraft } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import type { SelectedTorrentInput } from '../models/command.model';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';

export type PendingAddTorrent = {
  draft: TorrentDraft;
  selected: SelectedTorrentInput;
};

type Unsub = () => void;

@Injectable({ providedIn: 'root' })
export class OpenFilesService {
  private readonly platform = inject(PlatformService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  readonly pending = signal<string[]>([]);

  readonly pendingDrafts = signal<PendingAddTorrent[]>([]);

  /** Links that were dropped here, or that another app opened or shared, until the add dialog takes them. */
  readonly pendingLinks = signal<string[]>([]);

  private started = false;
  private unsubPaths: Unsub | null = null;
  private unsubDrafts: Unsub | null = null;
  private unsubLinks: Unsub | null = null;

  private readonly seenRecent = new Map<string, number>();
  private readonly RECENT_WINDOW_MS = 1500;

  start(): void {
    if (this.started) return;
    this.started = true;

    this.unsubPaths = window.bitbutler.window.onOpenFiles((paths: string[]) => {
      const safe = Array.isArray(paths)
        ? paths.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
        : [];
      if (!safe.length) return;

      this.pending.update((prev) => {
        const merged = [...prev, ...safe];
        return Array.from(new Set(merged));
      });
    });

    this.unsubLinks = window.bitbutler.window.onOpenLinks((links) => this.addLinks(links));

    this.unsubDrafts = window.bitbutler.window.onTorrentDrafts((drafts: TorrentDraft[]) => {
      const received = Array.isArray(drafts) ? drafts.filter(Boolean) : [];
      const safe = received.filter((draft) => !this.reportUnusable(draft));
      if (!safe.length) return;

      this.pending.set([]);

      this.pendingDrafts.update((prev) => {
        const mapped: PendingAddTorrent[] = [];

        for (const d of safe) {
          const path = (d.originalPath ?? '').trim();

          if (!path) continue;

          const originalName =
            (d.originalName?.trim() && d.originalName.trim()) ||
            (path.split(/[\\/]/).pop() ?? 'torrent.torrent');

          const selected: SelectedTorrentInput = { name: originalName, path };

          const infoHash =
            d.torrent?.infoHashV1?.toLowerCase().trim() ||
            d.torrent?.infoHashV2?.toLowerCase().trim() ||
            '';

          const key =
            (infoHash && `hash:${infoHash}`) || (path && `path:${path}`) || `name:${originalName}`;

          const now = Date.now();
          const prevTs = this.seenRecent.get(key) ?? 0;
          this.seenRecent.set(key, now);
          if (now - prevTs < this.RECENT_WINDOW_MS) {
            continue;
          }

          mapped.push({ draft: d, selected });
        }

        if (!mapped.length) return prev;

        const merged = [...prev, ...mapped];

        const out: PendingAddTorrent[] = [];
        const seen = new Set<string>();

        for (const item of merged) {
          const d = item.draft;

          const path = (d.originalPath ?? '').trim();
          const infoHash =
            d.torrent?.infoHashV1?.toLowerCase().trim() ||
            d.torrent?.infoHashV2?.toLowerCase().trim() ||
            '';

          const key =
            (infoHash && `hash:${infoHash}`) ||
            (path && `path:${path}`) ||
            `name:${item.selected.name}`;

          if (seen.has(key)) continue;
          seen.add(key);
          out.push(item);
        }

        return out;
      });
    });
  }

  stop(): void {
    this.unsubPaths?.();
    this.unsubPaths = null;

    this.unsubDrafts?.();
    this.unsubDrafts = null;

    this.unsubLinks?.();
    this.unsubLinks = null;

    this.started = false;
  }

  /** They come back as drafts, like the files that the system opens. */
  openDropped(files: File[]): Promise<void> {
    return window.bitbutler.window.openDroppedFiles(files);
  }

  addLinks(links: string[]): void {
    this.pendingLinks.update((prev) => Array.from(new Set([...prev, ...links])));
  }

  takeLinks(): string[] {
    const links = this.pendingLinks();
    this.pendingLinks.set([]);
    return links;
  }

  /** On a phone there is no path to look at, so a dialog about a broken file would be of no use. */
  private reportUnusable(draft: TorrentDraft): boolean {
    if (!draft.error || this.platform.can('localFileSystem')) return false;

    const message =
      draft.error.code === 'NO_LINK'
        ? this.translateService.instant('services.open-files.no-link')
        : `"${draft.originalName}": ${draft.error.message}`;
    // As text: the name comes from another app.
    this.toastService.showText(message, {
      type: 'danger',
      title: this.translateService.instant('services.open-files.failed-title'),
    });
    return true;
  }

  drainDrafts(): PendingAddTorrent[] {
    const cur = this.pendingDrafts();
    this.pendingDrafts.set([]);
    return cur;
  }

  consumeCurrentDraft(): void {
    this.pendingDrafts.update((prev) => {
      const out = [...prev];
      out.shift();
      return out;
    });
  }
}
