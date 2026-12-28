import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  model,
  viewChild,
} from '@angular/core';
import { faPause, faPlay } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { formatBytes, formatBytesPerSec } from '../../../pipes/format-bytes';
import { CommandBusService } from '../../../services/command-bus.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';

/** What the desktop status bar widgets offer, as a bottom sheet for the phone. */
@Component({
  selector: 'app-transfer-sheet',
  imports: [TranslatePipe, BbBottomSheet, BbBtnContent],
  templateUrl: './transfer-sheet.html',
  styleUrl: './transfer-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransferSheet {
  private readonly commandBus = inject(CommandBusService);
  private readonly serverState = inject(ServerStateStoreService);
  private readonly pollingService = inject(QbPollingService);

  protected readonly icons = { faPause, faPlay };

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
  protected readonly downloadSpeed = computed(() =>
    formatBytesPerSec(Number(this.state()?.['dl_info_speed'] ?? 0)),
  );
  protected readonly uploadSpeed = computed(() =>
    formatBytesPerSec(Number(this.state()?.['up_info_speed'] ?? 0)),
  );
  protected readonly freeSpace = computed(() =>
    formatBytes(Number(this.state()?.['free_space_on_disk'] ?? 0)),
  );

  private readonly turtle = viewChild<ElementRef<HTMLInputElement>>('turtle');

  // A tap flips the switch at once, but [checked] only writes when the value changes: if the
  // toggle failed, the server keeps reporting the old value and the switch would stay wrong.
  // Every poll puts the switch back to what the server says.
  private readonly _syncTurtle = effect(() => {
    this.state();
    const input = this.turtle()?.nativeElement;
    if (input) input.checked = this.alternative();
  });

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
