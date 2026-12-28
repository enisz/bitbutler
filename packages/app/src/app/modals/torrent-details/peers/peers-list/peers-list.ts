import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { NgbPopover } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { QbTorrentPeer } from '../../../../models/torrent.model';
import { formatBytesPerSec } from '../../../../pipes/format-bytes';
import { PEER_FLAG_DEFINITIONS, PeerFlagDefinition } from '../flags-tooltip/flags-tooltip.const';

@Component({
  selector: 'app-peers-list',
  imports: [TranslatePipe, FaIconComponent, BbTooltip, NgbPopover],
  templateUrl: './peers-list.html',
  styleUrl: './peers-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeersList {
  public readonly peers = input<QbTorrentPeer[]>([]);
  public readonly loading = input(false);

  protected readonly faCircleInfo = faCircleInfo;

  /** Client, connection and country, the country only when known. */
  protected meta(peer: QbTorrentPeer): string {
    return [peer.client, peer.connection, peer.country].filter(Boolean).join(' · ');
  }

  /** 0 to 100, for the bar. */
  protected progressWidth(peer: QbTorrentPeer): number {
    return Math.round(Math.max(0, Math.min(1, peer.progress)) * 100);
  }

  protected address(peer: QbTorrentPeer): string {
    return peer.ip.includes(':') ? `[${peer.ip}]:${peer.port}` : `${peer.ip}:${peer.port}`;
  }

  protected percent(peer: QbTorrentPeer): string {
    return `${Math.round(Math.max(0, Math.min(1, peer.progress)) * 100)}%`;
  }

  protected speed(value: number): string {
    return formatBytesPerSec(value);
  }

  protected trackById(_index: number, peer: QbTorrentPeer): string {
    return `${peer.ip}:${peer.port}`;
  }

  /** The known flag definitions among the peer's flags; their label and description are translation keys. */
  protected activeFlags(peer: QbTorrentPeer): PeerFlagDefinition[] {
    const active = new Set((peer.flags ?? '').split(' ').filter(Boolean));
    return PEER_FLAG_DEFINITIONS.filter((d) => active.has(d.flag));
  }
}
