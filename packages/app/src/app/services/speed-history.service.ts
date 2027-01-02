import { Injectable, signal } from '@angular/core';
import { QbServerState } from '../models/torrent.model';
import { SpeedSample, addSample } from '../utils/speed-history';

/**
 * The speeds of the last minutes. qBittorrent does not keep them, so every poll adds one here,
 * whichever view is open; they are gone when the app closes.
 */
@Injectable({ providedIn: 'root' })
export class SpeedHistoryService {
  private readonly _samples = signal<readonly SpeedSample[]>([]);
  public readonly samples = this._samples.asReadonly();

  private serverId: string | null = null;

  /** Starts over for another server. */
  public useServer(serverId: string | null): void {
    if (serverId === this.serverId) return;
    this.serverId = serverId;
    this._samples.set([]);
  }

  /** Takes the whole state: a poll leaves out the speeds that did not change. */
  public add(state: QbServerState | null, interval: number): void {
    if (!state) return;
    const sample = {
      at: Date.now(),
      down: Number(state['dl_info_speed'] ?? 0),
      up: Number(state['up_info_speed'] ?? 0),
      interval,
    };
    this._samples.update((samples) => addSample(samples, sample));
  }
}
