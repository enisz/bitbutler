import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { QbAppPreferences } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faChevronRight,
  faDownload,
  faEllipsis,
  faPause,
  faPlay,
  faRotate,
  faUpload,
} from '@fortawesome/free-solid-svg-icons';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbMenuSheet } from '../../../../components/bb-menu-sheet/bb-menu-sheet';
import { BbSectionCard } from '../../../../components/bb-section-card/bb-section-card';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { formatBytes, formatBytesPerSec } from '../../../../pipes/format-bytes';
import { HumanizeDurationPipe } from '../../../../pipes/humanize-duration-pipe';
import { CommandBusService } from '../../../../services/command-bus.service';
import { PlatformService } from '../../../../services/platform.service';
import { QbPollingService } from '../../../../services/qb-polling.service';
import { QbService } from '../../../../services/qb.service';
import { ServerStateStoreService } from '../../../../services/server-state-store.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { STATUS_GROUPS, SingleFilter } from '../../../../services/sidebar-filters.service';
import { SpeedHistoryService } from '../../../../services/speed-history.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';
import { ago } from '../../../../utils/ago';
import { averageDown } from '../../../../utils/speed-history';
import { diskFit } from '../../../../utils/torrent-stats';
import { turtleIcon } from '../../../../utils/turtle-icon';
import type { ContextMenuEntry } from '../../grid/context-menu/context-menu.types';
import { SpeedGraph } from '../speed-graph/speed-graph';

const MS_PER_MINUTE = 60 * 1000;
/** Slower than this is no basis for a remaining time. */
const MAX_ETA_MS = 100 * 24 * 60 * MS_PER_MINUTE;

/** What the server is doing at the moment, and the global limits. */
@Component({
  selector: 'app-now-card',
  imports: [
    BbMenuSheet,
    BbSectionCard,
    BbTooltip,
    FontAwesomeModule,
    HumanizeDurationPipe,
    SpeedGraph,
    TranslatePipe,
  ],
  templateUrl: './now-card.html',
  styleUrl: './now-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NowCard {
  private readonly commandBus = inject(CommandBusService);
  private readonly polling = inject(QbPollingService);
  private readonly qb = inject(QbService);
  private readonly store = inject(TorrentStoreService);
  private readonly serverId = inject(ServerStoreService).currentServerId;
  private readonly state = inject(ServerStateStoreService).state;

  /** A tile was pressed: show its torrents. */
  public readonly picked = output<SingleFilter>();

  protected readonly icons = {
    faChevronRight,
    faDownload,
    faEllipsis,
    faPause,
    faPlay,
    faRotate,
    faUpload,
    turtleIcon,
  };
  protected readonly isPhone = inject(PlatformService).isPhone;
  protected readonly samples = inject(SpeedHistoryService).samples;
  protected readonly reconnecting = computed(() => this.polling.linkState() === 'reconnecting');
  protected readonly paused = this.polling.userPaused;

  protected readonly downLimit = computed(() => this.number('dl_rate_limit'));
  protected readonly upLimit = computed(() => this.number('up_rate_limit'));
  protected readonly speeds = computed(() => [
    {
      id: 'down',
      label: 'pages.main.transfer.download',
      icon: faDownload,
      speed: split(formatBytesPerSec(this.number('dl_info_speed'))),
      limit: this.downLimit() > 0 ? formatBytesPerSec(this.downLimit()) : null,
      session: formatBytes(this.number('dl_info_data')),
      total: formatBytes(this.number('alltime_dl')),
    },
    {
      id: 'up',
      label: 'pages.main.transfer.upload',
      icon: faUpload,
      speed: split(formatBytesPerSec(this.number('up_info_speed'))),
      limit: this.upLimit() > 0 ? formatBytesPerSec(this.upLimit()) : null,
      session: formatBytes(this.number('up_info_data')),
      total: formatBytes(this.number('alltime_ul')),
    },
  ]);

  protected readonly total = this.store.totalCount;
  protected readonly counts = computed(() => {
    const count = { active: 0, downloading: 0, queued: 0 };
    for (const { state } of this.store.torrentsArray()) {
      if (STATUS_GROUPS.active.includes(state)) count.active++;
      if (STATUS_GROUPS.downloading.includes(state)) count.downloading++;
      if (state === 'queuedDL') count.queued++;
    }
    return count;
  });
  private readonly disk = computed(() =>
    diskFit(this.store.torrentsArray(), this.state()?.free_space_on_disk),
  );
  protected readonly remaining = computed(() => formatBytes(this.disk().remaining));
  protected readonly free = computed(() => {
    const { free } = this.disk();
    return free === null ? '-' : formatBytes(free);
  });
  /** In whole minutes as milliseconds; null when nothing is left or nothing comes. */
  protected readonly eta = computed(() => {
    const speed = averageDown(this.samples());
    const { remaining } = this.disk();
    if (!remaining || !speed) return null;
    const ms = Math.ceil(((remaining / speed) * 1000) / MS_PER_MINUTE) * MS_PER_MINUTE;
    return ms <= MAX_ETA_MS ? ms : null;
  });

  protected readonly alternative = computed(() => Boolean(this.state()?.use_alt_speed_limits));
  private readonly turtle = viewChild<ElementRef<HTMLInputElement>>('turtle');
  // A click flips the switch at once, but [checked] only writes when the value changes: if the
  // toggle failed, every poll puts the switch back to what the server says.
  private readonly _syncTurtle = effect(() => {
    this.state();
    const input = this.turtle()?.nativeElement;
    if (input) input.checked = this.alternative();
  });

  private readonly preferences = signal<QbAppPreferences | null>(null);
  protected readonly shareLimits = computed(() => {
    const p = this.preferences();
    if (!p) return null;
    const minutes = (enabled: boolean | undefined, value: number | undefined): number | null =>
      enabled && value != null && value >= 0 ? value * MS_PER_MINUTE : null;
    return {
      ratio: p.max_ratio_enabled ? p.max_ratio.toFixed(2) : null,
      times: [
        { id: 'seeding', ms: minutes(p.max_seeding_time_enabled, p.max_seeding_time) },
        {
          id: 'inactive',
          ms: minutes(p.max_inactive_seeding_time_enabled, p.max_inactive_seeding_time),
        },
      ],
    };
  });
  private readonly _loadOnServer = effect(() => {
    this.serverId();
    untracked(() => {
      this.preferences.set(null);
      void this.loadPreferences();
    });
  });

  private readonly now = signal(Date.now());
  /** How old the numbers are, while nothing new comes. */
  protected readonly age = computed(() => {
    const last = this.samples().at(-1);
    return last && (this.reconnecting() || this.paused()) ? ago(this.now() - last.at) : null;
  });
  private readonly _clock = effect((onCleanup) => {
    if (!this.reconnecting() && !this.paused()) return;
    const tick = () => this.now.set(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    onCleanup(() => clearInterval(timer));
  });

  protected readonly menuOpen = signal(false);
  protected readonly menuEntries: ContextMenuEntry[] = [
    {
      kind: 'item',
      id: 'start-all',
      label: 'pages.main.transfer.start-all',
      icon: faPlay,
      action: { type: 'TORRENT_RESUME_ALL' },
    },
    {
      kind: 'item',
      id: 'stop-all',
      label: 'pages.main.transfer.stop-all',
      icon: faPause,
      action: { type: 'TORRENT_PAUSE_ALL' },
    },
  ];

  constructor() {
    let open = 0;
    inject(NgbModal)
      .activeInstances.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((modals) => {
        // The share limits can only have changed in a dialog.
        if (modals.length < open) void this.loadPreferences();
        open = modals.length;
      });
  }

  protected setSpeedLimits(): void {
    this.commandBus.emit({ type: 'UI_LIMIT_TRANSFER', target: 'global' });
  }

  protected setShareLimits(): void {
    this.commandBus.emit({ type: 'UI_LIMIT_SHARE', target: 'global' });
  }

  protected toggleAlternative(): void {
    this.commandBus.emit({ type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' });
  }

  protected togglePolling(): void {
    this.polling.toggleUserPause();
  }

  private async loadPreferences(): Promise<void> {
    const serverId = this.serverId();
    if (!serverId) return;
    try {
      const preferences = await this.qb.app.preferences(serverId);
      if (this.serverId() === serverId) this.preferences.set(preferences);
    } catch (error) {
      console.error(NowCard.name, 'Failed to load the share limits', error);
    }
  }

  private number(key: string): number {
    return Number(this.state()?.[key] ?? 0);
  }
}

/** "2.5 MB/s" in two parts, for two sizes. */
function split(speed: string): { value: string; unit: string } {
  const [value, unit] = speed.split(' ');
  return { value, unit };
}
