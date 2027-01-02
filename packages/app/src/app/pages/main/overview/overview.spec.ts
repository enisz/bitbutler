import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTimeago } from 'ngx-timeago';
import { Torrent } from '../../../models/torrent.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { FakeResizeObserver } from '../../../test-utils/fake-resize-observer';
import { Overview } from './overview';

const ago = (days: number) => Math.floor(Date.now() / 1000 - days * 86400);

const torrent = (name: string, patch: Partial<Torrent> = {}): Partial<Torrent> => ({
  name,
  state: 'stalledUP',
  progress: 1,
  size: 1024,
  completed: 1024,
  amount_left: 0,
  added_on: ago(300),
  last_activity: ago(1),
  category: 'Films',
  tracker: 'https://a.org/announce',
  save_path: '/d',
  content_path: `/d/${name}`,
  uploaded: 100,
  downloaded: 200,
  ratio: 0.5,
  ...patch,
});

describe('Overview', () => {
  let fixture: ComponentFixture<Overview>;
  let restoreResizeObserver: () => void;
  const emit = vi.fn();
  const showOnly = vi.fn();

  const q = (selector: string) => fixture.nativeElement.querySelector(selector);
  const id = (name: string) => q(`[data-testid="${name}"]`);
  const load = (torrents: Record<string, Partial<Torrent>>) => {
    TestBed.inject(TorrentStoreService).applyMaindata({ full_update: true, torrents } as never);
    fixture.detectChanges();
  };

  beforeEach(() => {
    restoreResizeObserver = FakeResizeObserver.install();
    emit.mockReset();
    showOnly.mockReset();
    TestBed.configureTestingModule({
      imports: [Overview],
      providers: [
        provideTimeago(),
        { provide: CommandBusService, useValue: { emit } },
        { provide: SidebarFiltersService, useValue: { showOnly } },
        {
          provide: QbPollingService,
          useValue: { linkState: signal('connected'), userPaused: signal(false) },
        },
      ],
    });
    fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();
  });

  afterEach(() => restoreResizeObserver());

  it('waits for the first data, then tells an empty server apart', () => {
    expect(id('overview-loading')).not.toBeNull();
    load({});
    expect(id('overview-loading')).toBeNull();
    expect(id('overview-empty')).not.toBeNull();
    expect(q('app-now-card')).not.toBeNull();
  });

  it('with nothing wrong the first card has nothing to open', () => {
    load({ a: torrent('a') });
    expect(id('alert-failed').disabled).toBe(true);
    expect(id('alert-stuck').disabled).toBe(true);
    expect(id('alert-disk').textContent).toContain('disk.unknown');
    expect(id('idle-none')).not.toBeNull();
  });

  it('failed and stuck torrents open the list with only those', () => {
    load({
      a: torrent('a', { state: 'error' }),
      b: torrent('b', { state: 'stalledDL', progress: 0.5, last_activity: ago(3) }),
    });
    id('alert-failed').click();
    id('alert-stuck').click();
    expect(showOnly.mock.calls).toEqual([[{ status: 'errored' }], [{ special: 'stuck' }]]);
    expect(emit).toHaveBeenCalledWith({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
  });

  it('compares the downloads with the free space', () => {
    load({ a: torrent('a', { state: 'downloading', progress: 0.5, amount_left: 500 }) });
    const server = TestBed.inject(ServerStateStoreService);
    server.merge({ free_space_on_disk: 600 } as never);
    fixture.detectChanges();
    expect(id('alert-disk').textContent).toContain('disk.fits');
    server.merge({ free_space_on_disk: 400 } as never);
    fixture.detectChanges();
    expect(id('alert-disk').textContent).toContain('disk.short');
  });

  it('a row of the space card opens its category, tracker or folder', () => {
    load({ a: torrent('a') });
    const pick = () => q('[data-testid="space-rows"] .bb-bar').click();
    pick();
    id('space-tracker').click();
    fixture.detectChanges();
    pick();
    id('space-folder').click();
    fixture.detectChanges();
    pick();
    expect(showOnly.mock.calls).toEqual([
      [{ category: 'Films' }],
      [{ tracker: 'a.org' }],
      [{ folder: '/d' }],
    ]);
  });

  it('without a category there is nothing to filter by', () => {
    load({ a: torrent('a', { category: '' }) });
    const row = q('[data-testid="space-rows"] .bb-bar');
    expect(row.textContent).toContain('none.category');
    expect(row.disabled).toBe(true);
  });

  it('folds what is over six rows into one that cannot be opened', () => {
    load(
      Object.fromEntries(
        Array.from({ length: 8 }, (_, i) => [
          `h${i}`,
          torrent(`t${i}`, { category: `c${i}`, tracker: `https://t${i}.org/a` }),
        ]),
      ),
    );
    const rows = fixture.nativeElement.querySelectorAll('[data-testid="space-rows"] .bb-bar');
    expect(rows).toHaveLength(7);
    expect(rows[6].textContent).toContain('others');
    expect(rows[6].disabled).toBe(true);
    const trackers = fixture.nativeElement.querySelectorAll(
      '[data-testid="balance-rows"] tbody tr',
    );
    expect(trackers).toHaveLength(7);
    expect(trackers[6].querySelector('button')).toBeNull();
  });

  it('marks a ratio below one', () => {
    load({
      a: torrent('a'),
      b: torrent('b', { tracker: 'https://b.org/x', uploaded: 5, downloaded: 0 }),
    });
    const cells = [
      ...fixture.nativeElement.querySelectorAll('[data-testid="balance-rows"] td:last-child'),
    ].map((cell: HTMLElement) => [
      cell.textContent!.trim(),
      cell.classList.contains('bb-table__low'),
    ]);
    expect(cells).toEqual([
      ['0.50', true],
      ['∞', false],
    ]);
  });

  it('an idle torrent opens its details, "all" opens the list', () => {
    load({ a: torrent('a', { last_activity: ago(200) }) });
    q('[data-testid="idle-rows"] button').click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'a' });
    // In the header of the card, not in its body.
    expect(id('idle-all').closest('header')).not.toBeNull();
    id('idle-all').click();
    expect(showOnly).toHaveBeenCalledWith({ special: 'idle' });
  });

  it('shows twelve months, the largest with its amount', () => {
    load({ a: torrent('a', { added_on: ago(0) }) });
    const months = fixture.nativeElement.querySelectorAll('.bb-month');
    expect(months).toHaveLength(12);
    expect(months[11].querySelector('.bb-month__bar').style.height).toBe('100%');
    expect(fixture.nativeElement.querySelectorAll('.bb-month__top')).toHaveLength(1);
  });
});
