import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faBan, faXmark } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { normalizeIp } from '../../../utils/ip-address';
import { injectSaveErrorToast } from '../../../utils/save-error-toast';
import { QbSettingsStateService } from '../qb-settings-state.service';

const split = (text: string | undefined): string[] => (text ?? '').split('\n').filter(Boolean);

/** The addresses that the server never connects to. qBittorrent keeps them as one text. */
@Component({
  selector: 'app-banned-ips',
  imports: [BbBtnContent, BbSectionCard, BbTooltip, FontAwesomeModule, TranslatePipe],
  templateUrl: './banned-ips.html',
  styleUrl: './banned-ips.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BannedIps {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly qbService = inject(QbService);
  private readonly showError = injectSaveErrorToast();

  protected readonly icons = { faBan, faXmark };
  protected readonly addresses = computed(() => split(this.stateService.preferences()?.banned_IPs));
  protected readonly invalid = signal(false);
  protected readonly saving = signal(false);

  protected async ban(field: HTMLInputElement): Promise<void> {
    const ip = normalizeIp(field.value);
    this.invalid.set(!ip);
    if (!ip) return;
    if (await this.change((list) => [...new Set([...list, ip])].sort())) field.value = '';
  }

  protected async lift(ip: string): Promise<void> {
    await this.change((list) => list.filter((other) => other !== ip));
  }

  // The whole list is sent, so it is read again first: a peer may have been banned since.
  private async change(edit: (list: string[]) => string[]): Promise<boolean> {
    if (this.saving()) return false;
    const serverId = this.serverStore.currentServerId()!;
    this.saving.set(true);
    try {
      const fresh = await this.qbService.app.preferences(serverId);
      const banned_IPs = edit(split(fresh.banned_IPs)).join('\n');
      await this.qbService.app.setPreferences(serverId, { banned_IPs });
      const preferences = this.stateService.preferences();
      if (preferences) this.stateService.setPreferences({ ...preferences, banned_IPs });
      return true;
    } catch (error) {
      this.showError(error);
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}
