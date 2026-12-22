import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { formatBytesPerSec } from '../../../pipes/format-bytes';
import { CommandBusService } from '../../../services/command-bus.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';

/** What the desktop status bar widgets offer, as a bottom sheet for the phone. */
@Component({
  selector: 'app-transfer-sheet',
  imports: [TranslatePipe, BbBottomSheet],
  templateUrl: './transfer-sheet.html',
  styleUrl: './transfer-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransferSheet {
  private readonly commandBus = inject(CommandBusService);
  private readonly serverState = inject(ServerStateStoreService);
  private readonly pollingService = inject(QbPollingService);

  public readonly open = model(false);

  private readonly state = this.serverState.state;

  // qBittorrent's last reported status would read as "connected" while the server is unreachable.
  protected readonly connection = computed(() =>
    this.pollingService.linkState() === 'reconnecting'
      ? 'reconnecting'
      : String(this.state()?.['connection_status'] || 'offline'),
  );
  protected readonly dhtNodes = computed(() => Number(this.state()?.['dht_nodes'] ?? 0));
  protected readonly downloadLimit = computed(() => this.limit('dl_rate_limit'));
  protected readonly uploadLimit = computed(() => this.limit('up_rate_limit'));
  protected readonly alternative = computed(() => Boolean(this.state()?.['use_alt_speed_limits']));

  protected setLimits(): void {
    this.open.set(false);
    this.commandBus.emit({ type: 'UI_LIMIT_TRANSFER', target: 'global' });
  }

  protected toggleAlternative(): void {
    this.commandBus.emit({ type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' });
  }

  protected startAll(): void {
    this.open.set(false);
    this.commandBus.emit({ type: 'TORRENT_RESUME_ALL' });
  }

  protected stopAll(): void {
    this.open.set(false);
    this.commandBus.emit({ type: 'TORRENT_PAUSE_ALL' });
  }

  private limit(key: 'dl_rate_limit' | 'up_rate_limit'): string | null {
    const value = Number(this.state()?.[key] ?? 0);
    return value > 0 ? formatBytesPerSec(value) : null;
  }
}
