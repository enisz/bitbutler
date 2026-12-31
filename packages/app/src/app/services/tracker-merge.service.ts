import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { escapeHtml } from '../utils/escape-html';
import { setModalInput } from '../utils/modal-input';
import { TrackerChanges, inNewTiers, trackerChanges, trackerSource } from '../utils/trackers';
import { ModalLauncherService } from './modal-launcher.service';
import { QbService } from './qb.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

/** The trackers in a .torrent file. */
export interface TrackerFile {
  trackers?: string[];
  isPrivate?: boolean;
  /** The server that has the torrent, when it may not be the current one. */
  serverId?: string;
}

/** What a file changes on a torrent; bound to the server on which it was found. */
export interface TrackerMerge extends TrackerChanges {
  serverId: string;
  hash: string;
  isPrivate: boolean;
}

const suppressErrors = { suppressErrors: true };

/** Takes over the trackers of a .torrent file into a torrent that is on the server already. */
@Injectable({ providedIn: 'root' })
export class TrackerMergeService {
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  /** What the file would change, or null when it has nothing new. Throws when the server fails. */
  public async find(hash: string, file: TrackerFile): Promise<TrackerMerge | null> {
    const serverId = file.serverId ?? this.serverStoreService.currentServerId();
    if (!serverId || !file.trackers?.length) return null;

    const present = await this.qbService.torrents.trackers(serverId, hash, suppressErrors);
    const known = present.map(({ url }) => url).filter((url) => !trackerSource(url));
    const isPrivate = !!file.isPrivate;
    const changes = trackerChanges(known, file.trackers, isPrivate);
    if (changes.replace.length + changes.add.length === 0) return null;
    return { ...changes, serverId, hash, isPrivate };
  }

  /** Makes the changes, in a private torrent only after a question. False when nothing was done. */
  public async apply(merge: TrackerMerge): Promise<boolean> {
    if (merge.isPrivate && !(await this.confirm(merge))) return false;

    const { serverId, hash, replace, add } = merge;
    const { torrents } = this.qbService;
    try {
      for (const { from, to } of replace) {
        await torrents.editTracker(serverId, hash, from, to, suppressErrors);
      }
      if (add.length > 0) {
        const present = await torrents.trackers(serverId, hash, suppressErrors);
        await torrents.addTrackers(serverId, hash, inNewTiers(add, present), suppressErrors);
      }
      return true;
    } catch (err) {
      console.error(TrackerMergeService.name, 'apply', err);
      this.toastService.danger(
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant('services.tracker-merge.failed-title'),
      );
      return false;
    }
  }

  private async confirm({ replace, add }: TrackerMerge): Promise<boolean> {
    const { TrackerChangesDialog } =
      await import('../modals/tracker-changes/tracker-changes-dialog');
    const ref = this.modalLauncher.open(TrackerChangesDialog, { kind: 'confirm' });
    setModalInput(ref, 'changes', { replace, add });
    return ref.result.then(
      (confirmed) => confirmed === true,
      () => false,
    );
  }
}
