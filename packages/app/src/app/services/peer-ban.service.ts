import { Injectable, inject } from '@angular/core';
import { faBan, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import { escapeHtml } from '../utils/escape-html';
import { ConfirmService } from './confirm.service';
import { QbService } from './qb.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

const KEY = 'services.peer-ban';

/** Bans a peer after asking, because that is not only about the torrent where it was seen. */
@Injectable({ providedIn: 'root' })
export class PeerBanService {
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  /** Whether the peer is banned now. */
  public async ban(ip: string): Promise<boolean> {
    // Before the question, so that a server chosen meanwhile is not the one that bans.
    const serverId = this.serverStoreService.currentServerId();
    const confirmed = await this.confirmService.confirm(
      `${KEY}.confirm.title`,
      { text: `${KEY}.confirm.message`, data: { ip: escapeHtml(ip) } },
      `${KEY}.ban`,
      undefined,
      undefined,
      faBan,
      {
        variant: 'warning',
        icon: faTriangleExclamation,
        title: this.translateService.instant(`${KEY}.confirm.scope-title`),
        message: this.translateService.instant(`${KEY}.confirm.scope`),
      },
    );
    if (!confirmed || !serverId) return false;

    try {
      await this.qbService.transfer.banPeers(serverId, [ip], { suppressErrors: true });
      return true;
    } catch (err) {
      console.error(PeerBanService.name, 'ban', err);
      this.toastService.danger(
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant(`${KEY}.failed-title`),
      );
      return false;
    }
  }
}
