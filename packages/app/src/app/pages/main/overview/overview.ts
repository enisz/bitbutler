import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faCaretDown,
  faChevronRight,
  faCircleCheck,
  faCircleExclamation,
  faCircleQuestion,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { BarRow, BbBarList } from '../../../components/bb-bar-list/bb-bar-list';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { DEFAULT_LOCALE, LANGUAGE_LOCALE_MAP } from '../../../models/general-settings.model';
import { FilesizePipe } from '../../../pipes/filesize-pipe';
import { formatBytes } from '../../../pipes/format-bytes';
import { CommandBusService } from '../../../services/command-bus.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { SidebarFiltersService, SingleFilter } from '../../../services/sidebar-filters.service';
import { TorrentStatsService } from '../../../services/torrent-stats.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import {
  SpaceField,
  TrackerBalanceRow,
  addedByMonth,
  diskFit,
  lastActivity,
  ratioOf,
  sizeOnDisk,
  spaceBy,
  totalSpace,
  trackerBalance,
} from '../../../utils/torrent-stats';
import { NowCard } from './now-card/now-card';

const MAX_ROWS = 6;
const IDLE_ROWS = 5;
/** Not a possible category, tracker or folder. */
const OTHERS = '\n';

interface Alert {
  id: 'failed' | 'stuck' | 'disk';
  level: 'danger' | 'warning' | 'success' | 'secondary';
  icon: IconDefinition;
  title: string;
  sub: string;
  filter?: SingleFilter;
}

@Component({
  selector: 'app-overview',
  imports: [
    BbBarList,
    BbSectionCard,
    BbTooltip,
    FilesizePipe,
    FontAwesomeModule,
    NowCard,
    TimeagoPipe,
    TranslatePipe,
  ],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Overview {
  private readonly commandBus = inject(CommandBusService);
  private readonly sidebarFilters = inject(SidebarFiltersService);
  private readonly stats = inject(TorrentStatsService);
  private readonly store = inject(TorrentStoreService);
  private readonly serverState = inject(ServerStateStoreService).state;
  private readonly translate = inject(TranslateService);

  private readonly locale =
    LANGUAGE_LOCALE_MAP[this.translate.getCurrentLang() ?? ''] ?? DEFAULT_LOCALE;

  protected readonly icons = { faCaretDown, faChevronRight };
  protected readonly others = OTHERS;
  protected readonly ready = this.store.isPrimed;
  protected readonly empty = computed(() => this.store.totalCount() === 0);

  protected readonly alerts = computed<Alert[]>(() => [
    this.failedAlert(),
    this.stuckAlert(),
    this.diskAlert(),
  ]);

  protected readonly spaceFields: SpaceField[] = ['category', 'tracker', 'folder'];
  protected readonly spaceField = signal<SpaceField>('category');
  protected readonly spaceTotal = computed(() => totalSpace(this.stats.fileGroups()));
  protected readonly spaceRows = computed<BarRow[]>(() => {
    const field = this.spaceField();
    const { shown, rest } = split(spaceBy(this.stats.fileGroups(), field));
    const rows = shown.map((row) => ({ ...row, label: this.spaceLabel(field, row.key) }));
    if (rest.length) {
      rows.push({
        key: OTHERS,
        label: this.text('others', { count: rest.length }),
        size: rest.reduce((sum, row) => sum + row.size, 0),
        count: rest.reduce((sum, row) => sum + row.count, 0),
      });
    }
    return rows.map(({ key, label, size, count }) => ({
      key,
      label,
      value: size,
      text: formatBytes(size),
      tooltip: this.text('amount-tooltip', { label, size: formatBytes(size), count }),
      // The sidebar has no filter for torrents without a category.
      clickable: key !== '' && key !== OTHERS,
    }));
  });

  private readonly balance = computed(() => trackerBalance(this.store.torrentsArray()));
  protected readonly trackers = computed<TrackerBalanceRow[]>(() => {
    const { shown, rest } = split(this.balance());
    if (!rest.length) return shown;
    const uploaded = rest.reduce((sum, row) => sum + row.uploaded, 0);
    const downloaded = rest.reduce((sum, row) => sum + row.downloaded, 0);
    return [
      ...shown,
      { tracker: OTHERS, uploaded, downloaded, ratio: ratioOf(uploaded, downloaded) },
    ];
  });

  protected readonly idleCount = computed(() =>
    this.stats.idle().reduce((sum, group) => sum + group.length, 0),
  );
  protected readonly idleSpace = computed(() => totalSpace(this.stats.idle()));
  protected readonly idleRows = computed(() =>
    this.stats
      .idle()
      .slice(0, IDLE_ROWS)
      .map((group) => ({
        hash: group[0].hash,
        name: group[0].name,
        size: Math.max(...group.map(sizeOnDisk)),
        lastActivity: Math.max(...group.map(lastActivity)),
        ratio: group.reduce((sum, t) => sum + (t.ratio > 0 ? t.ratio : 0), 0),
      })),
  );

  private readonly added = computed(() => addedByMonth(this.stats.fileGroups(), Date.now()));
  protected readonly addedTotal = computed(() =>
    this.added().reduce((sum, row) => sum + row.size, 0),
  );
  protected readonly months = computed(() => {
    const short = new Intl.DateTimeFormat(this.locale, { month: 'short' });
    const long = new Intl.DateTimeFormat(this.locale, { month: 'long', year: 'numeric' });
    const rows = this.added();
    const max = Math.max(...rows.map((row) => row.size));
    return rows.map((row) => ({
      key: row.month.getTime(),
      label: short.format(row.month).replace('.', ''),
      height: max > 0 ? (row.size / max) * 100 : 0,
      top: max > 0 && row.size === max ? formatBytes(row.size, { round: 0 }) : '',
      tooltip: this.text('amount-tooltip', {
        label: long.format(row.month),
        size: formatBytes(row.size),
        count: row.count,
      }),
    }));
  });
  protected show(filter: SingleFilter | undefined): void {
    if (!filter) return;
    this.sidebarFilters.showOnly(filter);
    this.commandBus.emit({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
  }

  protected showSpace(key: string): void {
    const field = this.spaceField();
    if (field === 'category') this.show({ category: key });
    else if (field === 'tracker') this.show({ tracker: key });
    else this.show({ folder: key });
  }

  protected openDetails(hash: string): void {
    this.commandBus.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash });
  }

  protected trackerLabel(tracker: string): string {
    if (tracker === OTHERS) return this.text('others', { count: this.balance().length - MAX_ROWS });
    return this.spaceLabel('tracker', tracker);
  }

  protected formatRatio(ratio: number | null): string {
    if (ratio === null) return '-';
    return ratio === Infinity ? '∞' : ratio.toFixed(2);
  }

  private spaceLabel(field: SpaceField, key: string): string {
    return key === '' || key === '(none)' ? this.text(`none.${field}`) : key;
  }

  private failedAlert(): Alert {
    const failed = this.stats.failed();
    if (!failed.length) return this.fine('failed');
    const missing = failed.filter((t) => t.state === 'missingFiles').length;
    return {
      id: 'failed',
      level: 'danger',
      icon: faCircleExclamation,
      title: this.text('failed.title', { count: failed.length }),
      sub: this.text('failed.sub', { missing, errors: failed.length - missing }),
      filter: { status: 'errored' },
    };
  }

  private stuckAlert(): Alert {
    const stuck = this.stats.stuck();
    if (!stuck.length) return this.fine('stuck');
    return {
      id: 'stuck',
      level: 'warning',
      icon: faTriangleExclamation,
      title: this.text('stuck.title', { count: stuck.length }),
      sub: this.text('stuck.sub', { count: stuck.filter((t) => t.availability < 1).length }),
      filter: { special: 'stuck' },
    };
  }

  private diskAlert(): Alert {
    const { result, remaining, free } = diskFit(
      this.store.torrentsArray(),
      this.serverState()?.free_space_on_disk,
    );
    const looks = {
      fits: { level: 'success', icon: faCircleCheck },
      short: { level: 'danger', icon: faCircleExclamation },
      unknown: { level: 'secondary', icon: faCircleQuestion },
    } as const;
    return {
      id: 'disk',
      ...looks[result],
      title: this.text(`disk.${result}`),
      sub: this.text(free === null ? 'disk.sub-unknown' : 'disk.sub', {
        remaining: formatBytes(remaining),
        free: formatBytes(free),
      }),
    };
  }

  private fine(id: 'failed' | 'stuck'): Alert {
    return {
      id,
      level: 'success',
      icon: faCircleCheck,
      title: this.text(`${id}.none`),
      sub: this.text(`${id}.none-sub`),
    };
  }

  private text(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(`pages.main.overview.${key}`, params);
  }
}

function split<T>(rows: T[]): { shown: T[]; rest: T[] } {
  return { shown: rows.slice(0, MAX_ROWS), rest: rows.slice(MAX_ROWS) };
}
