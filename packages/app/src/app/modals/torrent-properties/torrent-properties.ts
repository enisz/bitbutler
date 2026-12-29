import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { BarRow, BbBarList } from '../../components/bb-bar-list/bb-bar-list';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { TYPE_ICON_MAP } from '../../components/bb-file-tree/file-icon';
import { BbPie, PieRow } from '../../components/bb-pie/bb-pie';
import { BbTooltip } from '../../directives/bb-tooltip';
import { DEFAULT_LOCALE, LANGUAGE_LOCALE_MAP } from '../../models/general-settings.model';
import { Torrent } from '../../models/torrent.model';
import { FilesizePipe } from '../../pipes/filesize-pipe';
import { formatBytes } from '../../pipes/format-bytes';
import { HumanizeDurationPipe } from '../../pipes/humanize-duration-pipe';
import { LocalTimestampPipe } from '../../pipes/local-timestamp-pipe';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { FILE_TYPES, FileType } from '../../utils/file-types';
import { StateKind, stateKind } from '../../utils/state-kind';
import { sharedWith, stateGroups, summarize } from '../../utils/torrent-properties';
import {
  SpaceField,
  StatRow,
  groupBySharedFiles,
  positive,
  spaceBy,
  trackerKeys,
} from '../../utils/torrent-stats';
import { FileTypesService } from './file-types.service';

type TabId = 'general' | 'distribution' | 'files';

const MAX_ROWS = 12;
/** Not a possible category, tag, tracker or folder. */
const OTHERS = '\n';

const STATE_COLORS: Record<StateKind, string> = {
  seeding: 'var(--bs-info)',
  downloading: 'var(--bs-success)',
  stalled: 'var(--bs-warning)',
  queued: 'var(--bb-accent)',
  checking: 'var(--bs-primary)',
  stopped: 'var(--bb-control-placeholder)',
  error: 'var(--bs-danger)',
  other: 'var(--bb-control-border)',
};

const TYPE_COLORS: Record<FileType, string> = {
  video: 'var(--bb-chart-1)',
  audio: 'var(--bb-chart-2)',
  image: 'var(--bb-chart-3)',
  document: 'var(--bb-chart-4)',
  archive: 'var(--bb-chart-5)',
  other: 'var(--bb-chart-other)',
};

/** What one torrent is, or what several add up to, as they were when the dialog opened. */
@Component({
  selector: 'app-torrent-properties',
  imports: [
    BbBarList,
    BbBtnContent,
    BbPie,
    BbTooltip,
    FilesizePipe,
    HumanizeDurationPipe,
    LocalTimestampPipe,
    TimeagoPipe,
    TranslatePipe,
  ],
  providers: [FileTypesService],
  templateUrl: './torrent-properties.html',
  styleUrl: './torrent-properties.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentProperties implements OnInit {
  readonly hashes = input<readonly string[]>([]);

  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly fileTypes = inject(FileTypesService);
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly translate = inject(TranslateService);
  private readonly serverId = inject(ServerStoreService).currentServer()?.id;

  private readonly locale =
    LANGUAGE_LOCALE_MAP[this.translate.getCurrentLang() ?? ''] ?? DEFAULT_LOCALE;

  protected readonly icons = { faXmark };

  protected readonly torrents = signal<readonly Torrent[]>([]);
  private readonly groups = computed(() => groupBySharedFiles(this.torrents()));

  /** The torrent when there is only one. */
  protected readonly single = computed(() => {
    const torrents = this.torrents();
    return torrents.length === 1 ? torrents[0] : null;
  });

  protected readonly tabs = computed<TabId[]>(() =>
    this.single() ? ['general', 'files'] : ['general', 'distribution', 'files'],
  );
  protected readonly activeTab = signal<TabId>('general');

  protected readonly summary = computed(() => summarize(this.torrents()));
  protected readonly ratio = computed(() => {
    const { ratio } = this.summary();
    if (ratio === null) return '-';
    return ratio === Infinity ? '∞' : ratio.toFixed(2);
  });
  protected readonly complete = computed(() => {
    const { onDisk, size } = this.summary();
    // The size of a torrent is not known before its metadata: 0 of 0 is not complete.
    return onDisk === size && this.torrents().every((t) => t.progress >= 1);
  });
  protected readonly states = computed(() =>
    stateGroups(this.torrents()).map((group) => ({ ...group, color: STATE_COLORS[group.kind] })),
  );

  protected readonly about = computed(() => {
    const t = this.single();
    if (!t) return null;
    const kind = stateKind(t.state);
    const trackers = trackerKeys(t).filter((tracker) => tracker !== '(none)');
    return {
      kind,
      color: STATE_COLORS[kind],
      rows: [
        { id: 'category', value: (t.category ?? '').trim() },
        { id: 'tags', value: (t.tags ?? '').trim() },
        { id: 'tracker', value: trackers.join(', ') },
        { id: 'folder', value: (t.save_path ?? '').trim() },
      ],
      shared: sharedWith(t, this.torrentStore.torrentsMap().values()),
      completed: positive(t.completion_on) || null,
      seedingTime: positive(t.seeding_time) * 1000,
      // Files that are not selected for download.
      wholeSize: positive(t.total_size) > positive(t.size) ? t.total_size : null,
    };
  });

  protected readonly fields: SpaceField[] = ['category', 'tag', 'tracker', 'folder'];
  protected readonly field = signal<SpaceField>('category');
  protected readonly spaceRows = computed<BarRow[]>(() => {
    const field = this.field();
    const rows = spaceBy(this.groups(), field);
    const shown = rows.slice(0, MAX_ROWS).map((row) => ({
      ...row,
      label:
        row.key === '' || row.key === '(none)'
          ? this.translate.instant(`pages.main.overview.none.${field}`)
          : row.key,
    }));
    const rest = rows.slice(MAX_ROWS);
    if (rest.length) {
      const sum = (pick: (row: StatRow) => number) => rest.reduce((n, row) => n + pick(row), 0);
      shown.push({
        key: OTHERS,
        label: this.translate.instant('pages.main.overview.others', { count: rest.length }),
        size: sum((row) => row.size),
        count: sum((row) => row.count),
      });
    }
    return shown.map(({ key, label, size, count }) => ({
      key,
      label,
      value: size,
      text: formatBytes(size),
      note: this.translate.instant('components.modals.torrent-properties.torrents', { count }),
      tooltip: this.translate.instant('pages.main.overview.amount-tooltip', {
        label,
        size: formatBytes(size),
        count,
      }),
    }));
  });

  protected readonly measures = ['size', 'count'] as const;
  protected readonly measure = signal<(typeof this.measures)[number]>('size');
  protected readonly fileRows = computed<PieRow[]>(() => {
    const measure = this.measure();
    const totals = this.fileTypes.totals();
    return FILE_TYPES.map((type) => {
      const value = totals[type][measure];
      return {
        key: type,
        label: this.translate.instant(`components.modals.torrent-properties.file-type.${type}`),
        value,
        text: measure === 'size' ? formatBytes(value) : value.toLocaleString(this.locale),
        color: TYPE_COLORS[type],
        icon: TYPE_ICON_MAP[type],
      };
    });
  });
  protected readonly fileCount = computed(() =>
    FILE_TYPES.reduce((sum, type) => sum + this.fileTypes.totals()[type].count, 0),
  );
  protected readonly fileTotal = computed(() => {
    const sum = this.fileRows().reduce((total, row) => total + row.value, 0);
    return this.measure() === 'size' ? formatBytes(sum) : sum.toLocaleString(this.locale);
  });

  ngOnInit(): void {
    const map = this.torrentStore.torrentsMap();
    this.torrents.set(this.hashes().flatMap((hash) => map.get(hash) ?? []));
  }

  protected selectTab(tab: TabId): void {
    this.activeTab.set(tab);
    if (tab !== 'files' || !this.serverId) return;
    // Torrents of the same files have to be asked only once.
    this.fileTypes.start(
      this.serverId,
      this.groups().map((group) => group.reduce((a, b) => (b.size > a.size ? b : a)).hash),
    );
  }
}
