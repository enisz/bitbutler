import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { faArrowsRotate } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../../../components/bb-btn-content/bb-btn-content';
import { BbSpinner } from '../../../../components/bb-spinner/bb-spinner';
import { QbLogPeerEntry } from '../../../../models/qbittorrent.model';
import { PlatformService } from '../../../../services/platform.service';
import { ToastService } from '../../../../services/toast.service';
import { LogCard, LogCards } from '../log-cards/log-cards';
import { PeerLogDataService } from '../peer-log-data.service';
import { PeerLogGrid } from '../peer-log-grid/peer-log-grid';
import { PEER_EVENTS, PeerEventId, filterPeers, peerEvent } from './peer-log.model';

/** The peers that a qBittorrent server blocked or banned: a grid, or cards on a phone. */
@Component({
  selector: 'app-peer-log',
  imports: [TranslatePipe, BbBtnContent, BbSpinner, PeerLogGrid, LogCards],
  providers: [PeerLogDataService],
  templateUrl: './peer-log.html',
  styleUrl: '../log-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeerLog {
  /** The server to follow, null while the log is not on screen. */
  public readonly serverId = input.required<string | null>();

  private readonly data = inject(PeerLogDataService);
  private readonly clipboard = inject(Clipboard);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public readonly isPhone = inject(PlatformService).isPhone;
  public readonly events = PEER_EVENTS;
  public readonly status = this.data.status;
  public readonly refreshing = this.data.refreshing;
  public readonly icons = { faArrowsRotate };
  public readonly total = computed(() => this.data.entries().length);

  public readonly searchText = signal('');
  public readonly activeEvents = signal<ReadonlySet<PeerEventId>>(
    new Set(PEER_EVENTS.map((event) => event.id)),
  );
  public readonly visible = computed(() =>
    filterPeers(this.data.entries(), this.activeEvents(), this.searchText()),
  );

  protected readonly describe = (entry: QbLogPeerEntry): LogCard => {
    const { level, icon, labelKey } = peerEvent(entry);
    return { text: entry.ip, strong: true, level, icon, labelKey, detail: entry.reason };
  };

  constructor() {
    effect(() => {
      const serverId = this.serverId();
      untracked(() => (serverId ? this.data.start(serverId) : this.data.stop()));
    });
  }

  public toggleEvent(id: PeerEventId): void {
    this.activeEvents.update((active) => {
      const next = new Set(active);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  public refresh(): void {
    void this.data.refresh();
  }

  public retry(): void {
    this.data.retry();
  }

  public copy(ip: string): void {
    this.clipboard.copy(ip);
    this.toastService.copied(
      ip,
      this.translateService.instant('pages.settings.tab.server-log.peers.col.ip'),
    );
  }
}
