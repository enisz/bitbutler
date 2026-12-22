import { Clipboard } from '@angular/cdk/clipboard';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TimeagoIntl, provideTimeago } from 'ngx-timeago';
import {
  QbLogEntry,
  QbLogMessageType,
  QbTorrentProperties,
} from '../../../models/qbittorrent.model';
import { Torrent } from '../../../models/torrent.model';
import { ToastService } from '../../../services/toast.service';
import { TorrentDetailsActionsService } from '../torrent-details-actions.service';
import { MergedTorrent, TorrentDetailsDataService } from '../torrent-details-data.service';
import { General } from './general';

const makeTorrent = (overrides: Partial<Torrent> = {}): Torrent => ({
  added_on: 1700000000,
  amount_left: 0,
  auto_tmm: false,
  availability: 0,
  category: '',
  completed: 0,
  completion_on: 0,
  content_path: '',
  dl_limit: 0,
  dlspeed: 0,
  download_path: '',
  downloaded: 0,
  downloaded_session: 0,
  eta: 0,
  f_l_piece_prio: false,
  force_start: false,
  hash: 'abc123',
  inactive_seeding_time_limit: 0,
  infohash_v1: '',
  infohash_v2: '',
  last_activity: 0,
  magnet_uri: '',
  max_inactive_seeding_time: 0,
  max_ratio: 0,
  max_seeding_time: 0,
  name: 'My Torrent',
  num_complete: 0,
  num_incomplete: 0,
  num_leechs: 0,
  num_seeds: 0,
  priority: 0,
  progress: 0,
  ratio: 0,
  ratio_limit: 0,
  save_path: '',
  seeding_time: 0,
  seeding_time_limit: 0,
  seen_complete: 0,
  seq_dl: false,
  size: 0,
  state: 'downloading',
  super_seeding: false,
  tags: '',
  time_active: 0,
  total_size: 0,
  tracker: '',
  trackers_count: 0,
  up_limit: 0,
  uploaded: 0,
  uploaded_session: 0,
  upspeed: 0,
  ...overrides,
});

const makeProperties = (overrides: Partial<QbTorrentProperties> = {}): QbTorrentProperties => ({
  save_path: '',
  creation_date: 1700000000,
  piece_size: 0,
  comment: '',
  total_wasted: 0,
  total_uploaded: 0,
  total_uploaded_session: 0,
  total_downloaded: 0,
  total_downloaded_session: 0,
  up_limit: 0,
  dl_limit: 0,
  time_elapsed: 0,
  seeding_time: 0,
  nb_connections: 0,
  nb_connections_limit: 0,
  share_ratio: 0,
  addition_date: 0,
  completion_date: 0,
  created_by: '',
  dl_speed_avg: 0,
  dl_speed: 0,
  eta: 0,
  last_seen: 0,
  peers: 0,
  peers_total: 0,
  pieces_have: 0,
  pieces_num: 0,
  reannounce: 0,
  seeds: 0,
  seeds_total: 0,
  total_size: 0,
  up_speed_avg: 0,
  up_speed: 0,
  isPrivate: false,
  infohash_v1: '',
  infohash_v2: '',
  ...overrides,
});

const makeLogEntry = (overrides: Partial<QbLogEntry> = {}): QbLogEntry => ({
  id: 1,
  message:
    'File error alert. Torrent: "My Torrent". File: "/path". Reason: "x error: Permission denied"',
  timestamp: 1700000000,
  type: QbLogMessageType.Warning,
  ...overrides,
});

describe('General', () => {
  let component: General;
  let fixture: ComponentFixture<General>;
  let mockDataService: {
    torrent: ReturnType<typeof signal<MergedTorrent | null>>;
    localPath: ReturnType<typeof signal<string | null>>;
    errorLog: ReturnType<typeof signal<QbLogEntry | null>>;
  };

  beforeEach(async () => {
    mockDataService = {
      torrent: signal(null),
      localPath: signal(null),
      errorLog: signal(null),
    };

    await TestBed.configureTestingModule({
      imports: [General],
      providers: [
        { provide: TorrentDetailsDataService, useValue: mockDataService },
        {
          provide: TorrentDetailsActionsService,
          useValue: {
            toggleAutoTmm: vi.fn(),
            toggleSequentialDownload: vi.fn(),
            toggleForceStart: vi.fn(),
            toggleSuperSeeding: vi.fn(),
            toggleFirstLastPiecePrio: vi.fn(),
          },
        },
        { provide: Clipboard, useValue: { copy: vi.fn() } },
        { provide: ToastService, useValue: { info: vi.fn(), danger: vi.fn() } },
        provideTimeago({ intl: { provide: TimeagoIntl, useClass: TimeagoIntl } }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(General);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should start with null torrent', () => {
    expect(component.torrent()).toBeNull();
  });

  describe('parseFileErrorReason', () => {
    it('extracts the short error and full reason from a file error alert message', () => {
      const message =
        'File error alert. Torrent: "ubuntu-26.04-desktop-amd64.iso". File: "/mnt/storage/filmek/test/ubuntu-26.04-desktop-amd64.iso.!qB". Reason: "ubuntu-26.04-desktop-amd64.iso file_open (/mnt/storage/filmek/test/ubuntu-26.04-desktop-amd64.iso.!qB) error: Permission denied"';

      const result = component.parseFileErrorReason(message);

      expect(result.short).toBe('Permission denied');
      expect(result.reason).toBe(
        'ubuntu-26.04-desktop-amd64.iso file_open (/mnt/storage/filmek/test/ubuntu-26.04-desktop-amd64.iso.!qB) error: Permission denied',
      );
    });

    it('falls back to the full reason when there is no "error:" segment', () => {
      const message = 'Some alert. Torrent: "My Torrent". Reason: "disk is full"';

      const result = component.parseFileErrorReason(message);

      expect(result.reason).toBe('disk is full');
      expect(result.short).toBe('disk is full');
    });

    it('falls back to the raw message when there is no Reason section', () => {
      const message = 'Added new torrent. Torrent: "My Torrent"';

      const result = component.parseFileErrorReason(message);

      expect(result.reason).toBe(message);
      expect(result.short).toBe(message);
    });
  });

  describe('rawLogJson', () => {
    it('formats the log entry as 4-space-indented JSON', () => {
      const entry: QbLogEntry = {
        id: 10672,
        message: 'File error alert.',
        timestamp: 1781772596,
        type: QbLogMessageType.Warning,
      };

      expect(component.rawLogJson(entry)).toBe(JSON.stringify(entry, null, 4));
    });
  });

  describe('stateVariant', () => {
    it('maps downloading to the success variant', () => {
      mockDataService.torrent.set({
        data: makeTorrent({ state: 'downloading' }),
        properties: makeProperties(),
      });
      fixture.detectChanges();
      expect(component.stateVariant()).toBe('success');
    });

    it('maps error to the danger variant', () => {
      mockDataService.torrent.set({
        data: makeTorrent({ state: 'error' }),
        properties: makeProperties(),
      });
      fixture.detectChanges();
      expect(component.stateVariant()).toBe('danger');
    });

    it('applies the variant as a text color class on the state label', () => {
      mockDataService.torrent.set({
        data: makeTorrent({ state: 'uploading' }),
        properties: makeProperties(),
      });
      fixture.detectChanges();

      const state = fixture.nativeElement.querySelector('.bb-hero-state');
      expect(state.classList.contains('text-info')).toBe(true);
    });
  });

  describe('hero progress bar', () => {
    beforeEach(() => {
      mockDataService.torrent.set({
        data: makeTorrent({ state: 'downloading' }),
        properties: makeProperties(),
      });
      fixture.detectChanges();
    });

    it('does not render the downloaded/total size line above the progress bar', () => {
      expect(fixture.nativeElement.querySelector('.bb-hero-pct__sub')).toBeNull();
    });

    it('renders the progress bar in compact mode', () => {
      const progress = fixture.nativeElement.querySelector('app-bb-progress .bb-progress');
      expect(progress.classList.contains('bb-progress--compact')).toBe(true);
    });
  });

  describe('toggleErrorLog', () => {
    it('flips errorLogExpanded', () => {
      expect(component.errorLogExpanded()).toBe(false);
      component.toggleErrorLog();
      expect(component.errorLogExpanded()).toBe(true);
      component.toggleErrorLog();
      expect(component.errorLogExpanded()).toBe(false);
    });
  });

  describe('error row rendering', () => {
    beforeEach(() => {
      mockDataService.torrent.set({
        data: makeTorrent({ state: 'downloading' }),
        properties: makeProperties(),
      });
      fixture.detectChanges();
    });

    it('does not render the error row when there is no errorLog', () => {
      expect(fixture.nativeElement.querySelector('.bb-error-banner')).toBeNull();
    });

    it('renders the error row with the short reason and reflects errorLogExpanded on the icon', () => {
      mockDataService.errorLog.set(makeLogEntry());
      fixture.detectChanges();

      const row = fixture.nativeElement.querySelector('.bb-error-banner');
      expect(row).not.toBeNull();
      expect(row.querySelector('.bb-error-banner__title').textContent).not.toContain(
        '[object Object]',
      );
      expect(row.querySelector('.bb-error-banner__message').textContent).toContain(
        'Permission denied',
      );

      const chevron = row.querySelector('.bb-error-banner__chevron');
      expect(chevron.classList.contains('bb-error-banner__chevron--expanded')).toBe(false);

      component.toggleErrorLog();
      fixture.detectChanges();

      expect(chevron.classList.contains('bb-error-banner__chevron--expanded')).toBe(true);

      const detail = row.querySelector('.bb-error-banner__detail');
      expect(detail.textContent).toContain('Permission denied');
    });
  });

  describe('date fields use the configured date format', () => {
    function sectionValueFor(headerFragment: string): string {
      const cells = Array.from(fixture.nativeElement.querySelectorAll('.bb-cell')) as HTMLElement[];
      const cell = cells.find((el) =>
        el.querySelector('.bb-cell__label')?.textContent?.includes(headerFragment),
      );
      return cell?.querySelector('.bb-cell__value')?.textContent?.trim() ?? '';
    }

    beforeEach(() => {
      mockDataService.torrent.set({
        data: makeTorrent({ last_activity: 0, added_on: 1700000000, completion_on: 1700000000 }),
        properties: makeProperties({ creation_date: 1700000000 }),
      });
      fixture.detectChanges();
    });

    it('renders blank for last-seen-complete when last_activity is 0', () => {
      expect(sectionValueFor('last-seen-complete')).toBe('');
    });

    it('renders a configured-format date for added-on', () => {
      expect(sectionValueFor('added-on')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });

    it('renders a configured-format date for completed-on', () => {
      expect(sectionValueFor('completed-on')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });

    it('renders a configured-format date for created-on', () => {
      expect(sectionValueFor('created-on')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });
  });

  describe('limits', () => {
    function cellValueFor(headerFragment: string): string {
      const cells = Array.from(fixture.nativeElement.querySelectorAll('.bb-cell')) as HTMLElement[];
      const cell = cells.find((el) =>
        el.querySelector('.bb-cell__label')?.textContent?.includes(headerFragment),
      );
      return (cell?.querySelector('.bb-cell__value')?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function peersSub(): string {
      const kpis = Array.from(
        fixture.nativeElement.querySelectorAll('.bb-hero-kpi'),
      ) as HTMLElement[];
      const kpi = kpis.find((el) =>
        el.querySelector('.bb-hero-kpi__label')?.textContent?.includes('general.peers'),
      );
      return (kpi?.querySelector('.bb-hero-kpi__sub')?.textContent ?? '').trim();
    }

    function render(torrent: Partial<Torrent>, properties: Partial<QbTorrentProperties>): void {
      mockDataService.torrent.set({
        data: makeTorrent(torrent),
        properties: makeProperties(properties),
      });
      fixture.detectChanges();
    }

    it('shows No Limit instead of -1 for an unlimited connection limit', () => {
      render({}, { nb_connections: 17, nb_connections_limit: -1 });

      expect(cellValueFor('general.connections')).toBe('17 (general.limit.no-limit)');
      expect(peersSub()).toBe('components.modals.torrent-details.general.connections-sub-no-limit');
    });

    it('shows the connection limit when one is set', () => {
      render({}, { nb_connections: 17, nb_connections_limit: 50 });

      expect(cellValueFor('general.connections')).toBe(
        '17 (50 components.modals.torrent-details.general.max)',
      );
      expect(peersSub()).toBe('components.modals.torrent-details.general.connections-sub');
    });

    it('shows No Limit for unlimited download and upload speed limits', () => {
      render({ dl_limit: 0, up_limit: -1 }, {});

      expect(cellValueFor('general.download-limit')).toBe('general.limit.no-limit');
      expect(cellValueFor('general.upload-limit')).toBe('general.limit.no-limit');
    });
  });

  it('marks date values so a narrow cell cannot break them apart', () => {
    mockDataService.torrent.set({
      data: makeTorrent({ added_on: 1700000000, completion_on: 1700000000 }),
      properties: makeProperties(),
    } as MergedTorrent);
    fixture.detectChanges();

    // Last activity, added on, completed on and created on.
    expect(fixture.nativeElement.querySelectorAll('.bb-date')).toHaveLength(4);
  });
});
