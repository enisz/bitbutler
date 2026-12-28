import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { CommandBusService } from './command-bus.service';
import { GeneralSettingsService } from './general-settings.service';
import { ToastService } from './toast.service';
import { TorrentStoreService } from './torrent-store.service';

/** What happens when a torrent being added is already on the server. */
@Injectable({ providedIn: 'root' })
export class DuplicateTorrentNoticeService {
  private readonly commandBusService = inject(CommandBusService);
  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly toastService = inject(ToastService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly translateService = inject(TranslateService);

  public show(hash: string | null, name: string): void {
    const shownName =
      name || (hash ? (this.torrentStoreService.torrentsMap().get(hash)?.name ?? '') : '');

    const message = shownName
      ? `"${shownName}"`
      : this.translateService.instant('services.duplicate-torrent.nothing-added');

    this.toastService.showText(message, {
      type: 'warning',
      title: this.translateService.instant('services.duplicate-torrent.title'),
      actions: hash
        ? [
            {
              label: this.translateService.instant('general.button.open-details'),
              kind: 'primary',
              onClick: () => this.commandBusService.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash }),
            },
          ]
        : [],
    });

    // As the old dialog did: select it in the list, unless a filter hides it there.
    if (hash) this.commandBusService.emit({ type: 'UI_SCROLL_TO_TORRENT', hash });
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
