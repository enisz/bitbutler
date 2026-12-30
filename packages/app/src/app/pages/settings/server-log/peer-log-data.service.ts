import { Injectable, inject } from '@angular/core';
import { QbLogPeerEntry } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { LogDataService } from './log-data.service';

/** The peers that qBittorrent blocked or banned. */
@Injectable()
export class PeerLogDataService extends LogDataService<QbLogPeerEntry> {
  private readonly log = inject(QbService).log;

  protected request(
    serverId: string,
    options: { last_known_id: number } | undefined,
    callOptions: { suppressErrors: boolean },
  ): Promise<QbLogPeerEntry[]> {
    return this.log.peers(serverId, options, callOptions);
  }

  protected contentOf({ ip, blocked, reason }: QbLogPeerEntry): string {
    return `${ip} ${blocked} ${reason}`;
  }
}
