import { Injectable, inject } from '@angular/core';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import { QbError } from '../models/qb-error.model';
import { isLocalHost } from '../utils/local-host';
import { ConfirmService } from './confirm.service';
import { ToastService } from './toast.service';

/**
 * Android 17 blocks servers on the local network until the user allows it. Its question is about
 * nearby devices and their position, so the app says first what it is for.
 */
@Injectable({ providedIn: 'root' })
export class LocalNetworkService {
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  /** Call it before signing in. Whatever the answer is, signing in may go on. */
  async prepare(host: string): Promise<void> {
    if (!isLocalHost(host)) return;
    if ((await window.bitbutler.localNetwork.getState()) !== 'prompt') return;

    const confirmed = await this.confirmService.confirm(
      'services.local-network.explain-title',
      'services.local-network.explain-message',
      'general.button.continue',
      'general.button.not-now',
      'md',
      faArrowRight,
      undefined,
      'primary',
    );
    if (confirmed) await window.bitbutler.localNetwork.request();
  }

  /** Shows why a server may not have answered. False when the permission is not the reason. */
  async reportBlocked(error: unknown, title: string): Promise<boolean> {
    if (!(error instanceof QbError) || error.code !== 'UNREACHABLE') return false;
    if ((await window.bitbutler.localNetwork.getState()) === 'granted') return false;

    this.toastService.showText(
      this.translateService.instant('services.local-network.blocked-message'),
      {
        type: 'danger',
        title,
        actions: [
          {
            label: this.translateService.instant('services.local-network.open-settings'),
            onClick: () => void window.bitbutler.localNetwork.openSettings(),
          },
        ],
      },
    );
    return true;
  }
}
