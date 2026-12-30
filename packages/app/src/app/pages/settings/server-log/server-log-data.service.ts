import { Injectable, inject } from '@angular/core';
import { QbLogEntry } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { LogDataService } from './log-data.service';

/** The general log of qBittorrent. */
@Injectable()
export class ServerLogDataService extends LogDataService<QbLogEntry> {
  private readonly log = inject(QbService).log;

  protected request(
    serverId: string,
    options: { last_known_id: number } | undefined,
    callOptions: { suppressErrors: boolean },
  ): Promise<QbLogEntry[]> {
    return this.log.main(serverId, options, callOptions);
  }

  protected contentOf(entry: QbLogEntry): string {
    return entry.message;
  }
}
