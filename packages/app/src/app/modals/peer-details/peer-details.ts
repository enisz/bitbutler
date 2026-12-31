import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faArrowDown, faArrowUp, faBan, faCopy, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { BbSectionCard } from '../../components/bb-section-card/bb-section-card';
import { QbTorrentPeer } from '../../models/torrent.model';
import { GridContextMenuService } from '../../pages/main/grid/context-menu/grid-context-menu.service';
import { formatBytes, formatBytesPerSec } from '../../pipes/format-bytes';
import { PeerBanService } from '../../services/peer-ban.service';
import { activePeerFlags, peerAddress, peerKey } from '../torrent-details/peers/peer.util';

interface DetailRow {
  id: string;
  labelKey: string;
  value: string;
  /** The country code of the flag before the value. */
  flag?: string;
}

const COL = 'components.modals.torrent-details.peers.col-def';
const TEXT = 'components.modals.peer-details';

const clamped = (value: number): number => Math.min(1, Math.max(0, value)) * 100;
const percent = (value: number): string => `${clamped(value).toFixed(1)}%`;

/** Everything known about one peer. Follows it while open, and keeps the last values once it left. */
@Component({
  selector: 'app-peer-details',
  imports: [BbBtnContent, BbSectionCard, FaIconComponent, TranslatePipe],
  templateUrl: './peer-details.html',
  styleUrl: './peer-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeerDetails {
  /** The peer as it was when the dialog opened. */
  readonly peer = input<QbTorrentPeer | null>(null);
  /** The peers of the torrent, as the opener receives them. */
  readonly peers = input<Signal<QbTorrentPeer[]> | null>(null);

  protected readonly activeModal = inject(NgbActiveModal);
  private readonly clipboard = inject(GridContextMenuService);
  private readonly translate = inject(TranslateService);
  private readonly peerBanService = inject(PeerBanService);

  protected readonly icons = { faBan, faCopy, faXmark };

  private readonly live = computed(() => {
    const opened = this.peer();
    if (!opened) return undefined;
    const key = peerKey(opened);
    return this.peers()?.().find((peer) => peerKey(peer) === key);
  });
  protected readonly connected = computed(() => !!this.live());
  protected readonly shown = linkedSignal<QbTorrentPeer | undefined, QbTorrentPeer | null>({
    source: this.live,
    computation: (live, previous) => live ?? previous?.value ?? this.peer(),
  });

  protected readonly address = computed(() => {
    const peer = this.shown();
    return peer ? peerAddress(peer) : '';
  });
  protected readonly progress = computed(() => {
    const progress = this.shown()?.progress;
    return progress == null ? null : { width: clamped(progress), text: percent(progress) };
  });
  protected readonly speeds = computed(() => {
    const peer = this.shown();
    if (!peer) return [];
    return [
      {
        id: 'download',
        icon: faArrowDown,
        speed: peer.dl_speed,
        amount: peer.downloaded,
      },
      {
        id: 'upload',
        icon: faArrowUp,
        speed: peer.up_speed,
        amount: peer.uploaded,
      },
    ]
      .filter(({ speed }) => speed != null)
      .map(({ speed, amount, ...rest }) => ({
        ...rest,
        speed: formatBytesPerSec(speed),
        amount: amount == null ? null : formatBytes(amount),
      }));
  });
  protected readonly rows = computed<DetailRow[]>(() => {
    const peer = this.shown();
    if (!peer) return [];
    const rows: (Omit<DetailRow, 'value'> & { value?: string })[] = [
      { id: 'address', labelKey: `${TEXT}.address`, value: this.address() },
      {
        id: 'country',
        labelKey: `${COL}.country`,
        value: peer.country_code && peer.country,
        flag: peer.country_code?.toLowerCase(),
      },
      { id: 'connection', labelKey: `${COL}.connection`, value: peer.connection },
      { id: 'client', labelKey: `${COL}.client`, value: peer.client },
      { id: 'peer-id-client', labelKey: `${TEXT}.peer-id-client`, value: peer.peer_id_client },
      {
        id: 'relevance',
        labelKey: `${COL}.relevance`,
        value: peer.relevance == null ? undefined : percent(peer.relevance),
      },
    ];
    return rows.flatMap(({ value, ...row }) => (value ? [{ ...row, value }] : []));
  });
  protected readonly flags = computed(() => activePeerFlags(this.shown()));
  protected readonly files = computed(() =>
    (this.shown()?.files ?? '').split('\n').filter(Boolean),
  );

  protected async ban(ip: string): Promise<void> {
    if (await this.peerBanService.ban(ip)) this.activeModal.close();
  }

  protected copyAddress(): void {
    this.clipboard.copyToClipboard(this.address(), this.translate.instant(`${TEXT}.address`));
  }
}
