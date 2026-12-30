import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { QbTorrentPeer } from '../../../../models/torrent.model';
import { formatBytesPerSec } from '../../../../pipes/format-bytes';
import { isSelectingText } from '../../../../utils/selection';
import { peerAddress, peerKey } from '../peer.util';

@Component({
  selector: 'app-peers-list',
  imports: [TranslatePipe, BbTooltip],
  templateUrl: './peers-list.html',
  styleUrl: './peers-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeersList {
  public readonly peers = input<QbTorrentPeer[]>([]);
  public readonly loading = input(false);

  public readonly peerOpen = output<QbTorrentPeer>();

  protected readonly key = peerKey;
  protected readonly address = peerAddress;

  protected onClick(peer: QbTorrentPeer): void {
    if (!isSelectingText()) this.peerOpen.emit(peer);
  }

  /** Client, connection and country, the country only when known. */
  protected meta(peer: QbTorrentPeer): string {
    return [peer.client, peer.connection, peer.country].filter(Boolean).join(' · ');
  }

  /** 0 to 100, for the bar. */
  protected progressWidth(peer: QbTorrentPeer): number {
    return Math.round(Math.max(0, Math.min(1, peer.progress)) * 100);
  }

  protected percent(peer: QbTorrentPeer): string {
    return `${Math.round(Math.max(0, Math.min(1, peer.progress)) * 100)}%`;
  }

  protected speed(value: number): string {
    return formatBytesPerSec(value);
  }
}
