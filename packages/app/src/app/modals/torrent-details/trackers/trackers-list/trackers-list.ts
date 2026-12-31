import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { QbTorrentTracker, QbTrackerStatus } from '../../../../models/qbittorrent.model';
import { trackerHost, trackerSource } from '../../../../utils/trackers';

const STATUS_KEYS: Record<number, string> = {
  [QbTrackerStatus.Disabled]: 'components.modals.torrent-details.trackers.status.disabled',
  [QbTrackerStatus.NotContacted]: 'components.modals.torrent-details.trackers.status.not-contacted',
  [QbTrackerStatus.Working]: 'components.modals.torrent-details.trackers.status.working',
  [QbTrackerStatus.Updating]: 'components.modals.torrent-details.trackers.status.updating',
  [QbTrackerStatus.NotWorking]: 'components.modals.torrent-details.trackers.status.not-working',
};

@Component({
  selector: 'app-trackers-list',
  imports: [FontAwesomeModule, TranslatePipe],
  templateUrl: './trackers-list.html',
  styleUrl: './trackers-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackersList {
  public readonly trackers = input<QbTorrentTracker[]>([]);
  public readonly loading = input(false);
  public readonly menu = output<{ tracker: QbTorrentTracker; event: MouseEvent }>();

  protected readonly icons = { faEllipsis };

  protected readonly stats = ['num_seeds', 'num_leeches', 'num_peers', 'num_downloaded'] as const;

  /** The real trackers; DHT, PeX and LSD go to `sources`. */
  protected readonly realTrackers = computed(() =>
    this.trackers().filter((tracker) => !trackerSource(tracker.url)),
  );

  protected readonly sources = computed(() =>
    this.trackers().flatMap((tracker) => {
      const name = trackerSource(tracker.url);
      return name ? [{ name, tracker }] : [];
    }),
  );

  protected host(tracker: QbTorrentTracker): string {
    return trackerHost(tracker.url);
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
