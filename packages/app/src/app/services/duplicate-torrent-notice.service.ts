import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ToastAction } from '../models/toast.model';
import { trackerHost } from '../utils/trackers';
import { CommandBusService } from './command-bus.service';
import { GeneralSettingsService } from './general-settings.service';
import { ToastService } from './toast.service';
import { TorrentStoreService } from './torrent-store.service';
import { TrackerFile, TrackerMerge, TrackerMergeService } from './tracker-merge.service';

/** The notice does not wait longer for the server to list the trackers. */
const TRACKERS_TIMEOUT_MS = 3000;

/** What happens when a torrent being added is already on the server. */
@Injectable({ providedIn: 'root' })
export class DuplicateTorrentNoticeService {
  private readonly commandBusService = inject(CommandBusService);
  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly toastService = inject(ToastService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly translateService = inject(TranslateService);
  private readonly trackerMerge = inject(TrackerMergeService);

  /** With the `file` that was opened, the notice also offers the trackers that are new in it. */
  public show(hash: string | null, name: string, file?: TrackerFile): void {
    // As the old dialog did: select it in the list, unless a filter hides it there.
    if (hash) this.commandBusService.emit({ type: 'UI_SCROLL_TO_TORRENT', hash });

    if (!hash || !file?.trackers?.length) this.showToast(hash, name, null);
    else void this.findTrackers(hash, file).then((merge) => this.showToast(hash, name, merge));
  }

  /** Null when there is nothing new or the server does not tell. */
  private async findTrackers(hash: string, file: TrackerFile): Promise<TrackerMerge | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), TRACKERS_TIMEOUT_MS);
    });
    try {
      return await Promise.race([this.trackerMerge.find(hash, file), timeout]);
    } catch (err) {
      console.error(DuplicateTorrentNoticeService.name, 'findTrackers', err);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async addTrackers(merge: TrackerMerge): Promise<void> {
    if (!(await this.trackerMerge.apply(merge))) return;
    const hosts = [...merge.replace.map(({ to }) => to), ...merge.add].map(trackerHost);
    this.toastService.showText([...new Set(hosts)].map((host) => `"${host}"`).join(', '), {
      type: 'success',
      title: this.translateService.instant('services.duplicate-torrent.trackers-updated-title'),
    });
  }

  private showToast(hash: string | null, name: string, merge: TrackerMerge | null): void {
    const shownName =
      name || (hash ? (this.torrentStoreService.torrentsMap().get(hash)?.name ?? '') : '');

    const text = shownName
      ? `"${shownName}"`
      : this.translateService.instant('services.duplicate-torrent.nothing-added');

    const count = merge ? merge.replace.length + merge.add.length : 0;
    const message = merge
      ? `${text}\n${this.translateService.instant('services.duplicate-torrent.new-trackers', { count })}`
      : text;

    const actions: ToastAction[] = [];
    if (hash) {
      actions.push({
        // Beside a second button there is only room for the short label.
        label: this.translateService.instant(
          merge ? 'services.duplicate-torrent.details' : 'general.button.open-details',
        ),
        kind: merge ? 'outline' : 'primary',
        onClick: () => this.commandBusService.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash }),
      });
    }
    if (merge) {
      actions.push({
        label: this.translateService.instant('services.duplicate-torrent.update-trackers'),
        kind: 'primary',
        onClick: () => void this.addTrackers(merge),
      });
    }

    this.toastService.showText(message, {
      type: 'warning',
      title: this.translateService.instant('services.duplicate-torrent.title'),
      actions,
    });
  }

  /** Honours the "delete .torrent files when the torrent already exists" setting. */
  public async deleteSourceIfEnabled(path: string | null | undefined): Promise<void> {
    if (!path) return;

    const settings = await this.generalSettingsService.load();
    if (!settings.behavior.deleteTorrentFileOnDuplicate) return;

    try {
      const result = await window.bitbutler.torrent.deleteFile({ path });
      if (!result?.ok) this.reportDeleteFailure(path, result?.error ?? '');
    } catch (err: unknown) {
      this.reportDeleteFailure(path, err instanceof Error ? err.message : String(err));
    }
  }

  private reportDeleteFailure(path: string, reason: string): void {
    console.error(
      DuplicateTorrentNoticeService.name,
      'Failed to delete torrent file',
      path,
      reason,
    );
    this.toastService.danger(
      reason,
      this.translateService.instant('services.duplicate-torrent.delete-failed-title'),
    );
  }
}
