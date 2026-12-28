import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { QbTorrentTracker, QbTrackerStatus } from '../../../../models/qbittorrent.model';

const STATUS_KEYS: Record<number, string> = {
  [QbTrackerStatus.Disabled]: 'components.modals.torrent-details.trackers.status.disabled',
  [QbTrackerStatus.NotContacted]: 'components.modals.torrent-details.trackers.status.not-contacted',
  [QbTrackerStatus.Working]: 'components.modals.torrent-details.trackers.status.working',
  [QbTrackerStatus.Updating]: 'components.modals.torrent-details.trackers.status.updating',
  [QbTrackerStatus.NotWorking]: 'components.modals.torrent-details.trackers.status.not-working',
};

/** qBittorrent lists DHT, PeX and LSD among the trackers as "** [DHT] **". */
const SOURCE_PATTERN = /^\*\*\s*\[(.+?)\]\s*\*\*$/;

@Component({
  selector: 'app-trackers-list',
  imports: [TranslatePipe],
  templateUrl: './trackers-list.html',
  styleUrl: './trackers-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackersList {
  public readonly trackers = input<QbTorrentTracker[]>([]);
  public readonly loading = input(false);

  protected readonly stats = ['num_seeds', 'num_leeches', 'num_peers', 'num_downloaded'] as const;

  /** The real trackers; DHT, PeX and LSD go to `sources`. */
  protected readonly realTrackers = computed(() =>
    this.trackers().filter((tracker) => !SOURCE_PATTERN.test(tracker.url)),
  );

  protected readonly sources = computed(() =>
    this.trackers().flatMap((tracker) => {
      const name = SOURCE_PATTERN.exec(tracker.url)?.[1];
      return name ? [{ name, tracker }] : [];
    }),
  );

  /** The host for the card title, or the whole url when it does not parse. */
  protected host(tracker: QbTorrentTracker): string {
    try {
      return new URL(tracker.url).hostname || tracker.url;
    } catch {
      return tracker.url;
    }
  }

  public count(value: number): string {
    return Number.isFinite(value) && value >= 0 ? String(value) : '-';
  }

  protected statusKey(tracker: QbTorrentTracker): string {
    return STATUS_KEYS[tracker.status] ?? String(tracker.status);
  }

  protected isWorking(tracker: QbTorrentTracker): boolean {
    return tracker.status === QbTrackerStatus.Working;
  }

  protected isFailing(tracker: QbTorrentTracker): boolean {
    return tracker.status === QbTrackerStatus.NotWorking;
  }
}
