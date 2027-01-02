import { EventEmitter, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CommandBusService } from '../../../../services/command-bus.service';
import { PlatformService } from '../../../../services/platform.service';
import { QbPollingService } from '../../../../services/qb-polling.service';
import { QbService } from '../../../../services/qb.service';
import { ServerStateStoreService } from '../../../../services/server-state-store.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { SpeedHistoryService } from '../../../../services/speed-history.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';
import { FakeResizeObserver } from '../../../../test-utils/fake-resize-observer';
import { NowCard } from './now-card';

describe('NowCard', () => {
  let fixture: ComponentFixture<NowCard>;
  let restoreResizeObserver: () => void;
  const emit = vi.fn();
  const toggleUserPause = vi.fn();
  const preferences = vi.fn();
  const linkState = signal<'connected' | 'reconnecting'>('connected');
  const userPaused = signal(false);
  const isPhone = signal(false);
  const serverId = signal<string | null>('a');
  let modals: EventEmitter<unknown[]>;

  const id = (name: string): HTMLElement =>
    fixture.nativeElement.querySelector(`[data-testid="${name}"]`);
  const merge = (state: object) => {
    TestBed.inject(ServerStateStoreService).merge(state as never);
    fixture.detectChanges();
  };
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    restoreResizeObserver = FakeResizeObserver.install();
    for (const mock of [emit, toggleUserPause, preferences]) mock.mockReset();
    preferences.mockResolvedValue({ max_ratio_enabled: true, max_ratio: 2 });
    linkState.set('connected');
    userPaused.set(false);
    isPhone.set(false);
    serverId.set('a');
    modals = new EventEmitter();
    TestBed.configureTestingModule({
      imports: [NowCard],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        { provide: NgbModal, useValue: { activeInstances: modals } },
        { provide: PlatformService, useValue: { isPhone } },
        { provide: QbPollingService, useValue: { linkState, userPaused, toggleUserPause } },
        { provide: QbService, useValue: { app: { preferences } } },
        { provide: ServerStoreService, useValue: { currentServerId: serverId } },
      ],
    });
    TestBed.inject(TorrentStoreService).applyMaindata({
      full_update: true,
      torrents: {
        a: { state: 'downloading', progress: 0.5, amount_left: 6 * 1024 ** 3 },
        b: { state: 'queuedDL', progress: 0 },
        c: { state: 'uploading', progress: 1 },
        d: { state: 'stalledUP', progress: 1 },
      },
    } as never);
    fixture = TestBed.createComponent(NowCard);
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => restoreResizeObserver());

  it('shows the speeds, and the limits open their dialog', () => {
    merge({ dl_info_speed: 2.5 * 1024 ** 2, up_rate_limit: 1024 ** 2 });
    expect(id('now-down').textContent).toContain('2.5');
    expect(id('now-limit-down').textContent).toContain('no-limit');
    expect(id('now-limit-up').textContent).not.toContain('no-limit');
    id('now-limit-up').click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_LIMIT_TRANSFER', target: 'global' });
  });

  it('counts the torrents as the filters of the list do, and opens them', () => {
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    expect(id('now-active').textContent).toMatch(/2\s*\/ 4/);
    expect(id('now-downloading').querySelector('.bb-now__tile-value')!.textContent).toBe('2');
    id('now-active').click();
    id('now-downloading').click();
    expect(picked.mock.calls).toEqual([[{ status: 'active' }], [{ status: 'downloading' }]]);
  });

  it('has a remaining time only while something comes', () => {
    expect(id('now-eta')).toBeNull();
    const history = TestBed.inject(SpeedHistoryService);
    history.add({ dl_info_speed: 1024 ** 2 } as never, 2000);
    fixture.detectChanges();
    expect(id('now-eta')).not.toBeNull();
    // 6 GB at 1 MB/s are 102.4 minutes.
    expect(fixture.componentInstance['eta']()).toBe(103 * 60 * 1000);
  });

  it('does not know the free space before the server tells it', () => {
    expect(id('now-free').querySelector('.bb-now__tile-value')!.textContent).toBe('-');
    merge({ free_space_on_disk: 1024 ** 3 });
    expect(id('now-free').textContent).toContain('1 GB');
  });

  it('loads the share limits again after a dialog closes and for another server', async () => {
    expect(id('now-shares').textContent).toContain('2.00');
    id('now-shares').click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_LIMIT_SHARE', target: 'global' });

    preferences.mockResolvedValue({ max_ratio_enabled: true, max_ratio: 3 });
    modals.emit([{}]);
    expect(preferences).toHaveBeenCalledTimes(1);
    modals.emit([]);
    await settle();
    expect(id('now-shares').textContent).toContain('3.00');

    serverId.set('b');
    await settle();
    expect(preferences).toHaveBeenLastCalledWith('b');
  });

  it('puts the switch back to what the server says', () => {
    const input = id('now-turtle') as HTMLInputElement;
    input.click();
    expect(emit).toHaveBeenCalledWith({ type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' });
    expect(input.checked).toBe(true);
    merge({ use_alt_speed_limits: false });
    expect(input.checked).toBe(false);
  });

  it('tells how old the numbers are while paused and while reconnecting', () => {
    TestBed.inject(SpeedHistoryService).add({} as never, 2000);
    fixture.detectChanges();
    expect(id('now-age')).toBeNull();

    id('now-pause').click();
    expect(toggleUserPause).toHaveBeenCalled();
    userPaused.set(true);
    fixture.detectChanges();
    expect(id('now-age')).not.toBeNull();

    userPaused.set(false);
    linkState.set('reconnecting');
    fixture.detectChanges();
    expect(id('now-age')).not.toBeNull();
    expect(id('now-reconnecting')).not.toBeNull();
    expect(id('now-turtle')).toBeNull();
  });

  it('starts and stops all torrents from a menu on a phone', () => {
    expect(id('now-menu')).toBeNull();
    isPhone.set(true);
    fixture.detectChanges();
    id('now-menu').click();
    fixture.detectChanges();
    id('more-entry-stop-all').click();
    expect(emit).toHaveBeenCalledWith({ type: 'TORRENT_PAUSE_ALL' });
  });
});
