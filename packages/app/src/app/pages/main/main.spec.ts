import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { ToastAnchor } from '../../directives/toast-anchor';
import { BackService } from '../../services/back.service';
import { CommandBusService } from '../../services/command-bus.service';
import { ModalLauncherService } from '../../services/modal-launcher.service';
import { PlatformService } from '../../services/platform.service';
import { QbPollingService } from '../../services/qb-polling.service';
import { RssStoreService } from '../../services/rss-store.service';
import { SelectionStoreService } from '../../services/selection-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { SidebarFiltersService } from '../../services/sidebar-filters.service';
import { SpeedHistoryService } from '../../services/speed-history.service';
import { ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { TorrentListStateService } from '../../services/torrent-list-state.service';
import { TorrentNotesService } from '../../services/torrent-notes.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { FakeResizeObserver } from '../../test-utils/fake-resize-observer';
import { Main } from './main';

describe('Main', () => {
  let component: Main;
  let fixture: ComponentFixture<Main>;

  let themeMock: {
    family: ReturnType<typeof signal<string>>;
    effectiveMode: ReturnType<typeof signal<'dark' | 'light'>>;
  };
  let serverStoreMock: {
    currentServer: ReturnType<typeof signal<any>>;
    currentServerId: ReturnType<typeof signal<string | null>>;
    refresh: ReturnType<typeof vi.fn>;
  };

  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  let torrentStoreMock: {
    applyMaindata: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

  let qbPollingMock: {
    startMaindataPolling: ReturnType<typeof vi.fn>;
    linkState: ReturnType<typeof signal<'connected' | 'reconnecting'>>;
    getPollingInterval: () => number;
  };

  let listState: {
    view: ReturnType<typeof signal<'grid' | 'cards'>>;
    selectionMode: ReturnType<typeof signal<boolean>>;
    clearSelection: ReturnType<typeof vi.fn>;
  };
  const route = new BehaviorSubject(convertToParamMap({ view: 'torrent-list' }));
  let platform: { isPhone: ReturnType<typeof signal<boolean>>; can: () => boolean };

  async function createComponent(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [Main],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: route } },
        { provide: ThemeService, useValue: themeMock },
        { provide: ServerStoreService, useValue: serverStoreMock },
        { provide: QbPollingService, useValue: qbPollingMock },
        { provide: TorrentStoreService, useValue: torrentStoreMock },
        { provide: TorrentNotesService, useValue: { prune } },
        { provide: TorrentListStateService, useValue: listState },
        { provide: PlatformService, useValue: platform },
        { provide: SelectionStoreService, useValue: { selected: signal([]) } },
        { provide: CommandBusService, useValue: { emit: commandEmit } },
        { provide: ModalLauncherService, useValue: { open: openModal } },
        { provide: ToastService, useValue: toastMock },
        { provide: RssStoreService, useValue: { connect: connectRss } },
        { provide: SidebarFiltersService, useValue: { load: loadFilters } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(Main, {
        set: { imports: [TranslatePipe, ToastAnchor], schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(Main);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const toastMock = { registerAnchor: vi.fn(() => () => undefined), refreshPosition: vi.fn() };
  const commandEmit = vi.fn();
  const connectRss = vi.fn();
  const loadFilters = vi.fn();
  const prune = vi.fn(async () => undefined);
  const openModal = vi.fn().mockReturnValue({ result: Promise.resolve() });
  let restoreResizeObserver: () => void;

  afterEach(() => restoreResizeObserver());

  beforeEach(() => {
    restoreResizeObserver = FakeResizeObserver.install();
    commandEmit.mockReset();
    loadFilters.mockReset();
    route.next(convertToParamMap({ view: 'torrent-list' }));
    listState = {
      view: signal<'grid' | 'cards'>('grid'),
      selectionMode: signal(false),
      clearSelection: vi.fn(),
    };
    platform = { isPhone: signal(false), can: () => false };
    themeMock = {
      family: signal('bitbutler'),
      effectiveMode: signal<'dark' | 'light'>('dark'),
    };
    serverStoreMock = {
      currentServer: signal(null),
      currentServerId: signal(null),
      refresh: vi.fn().mockResolvedValue(undefined),
    };
    torrentStoreMock = {
      applyMaindata: vi.fn(),
      clear: vi.fn(),
    };
    qbPollingMock = {
      startMaindataPolling: vi.fn().mockReturnValue(new Subject()),
      linkState: signal<'connected' | 'reconnecting'>('connected'),
      getPollingInterval: () => 2000,
    };
  });

  it('lifts the toasts above its bottom bar', async () => {
    toastMock.registerAnchor.mockClear();
    await createComponent();
    expect(toastMock.registerAnchor).toHaveBeenCalledWith(
      fixture.nativeElement.querySelector('main > footer'),
    );
  });

  it('on a phone lifts the toasts above the add button too', async () => {
    platform.isPhone.set(true);
    toastMock.registerAnchor.mockClear();
    await createComponent();
    expect(toastMock.registerAnchor).toHaveBeenCalledWith(
      fixture.nativeElement.querySelector('.bb-fab'),
    );
  });

  it('cleans up the notes only when the whole list arrives', async () => {
    prune.mockClear();
    const poll$ = new Subject<unknown>();
    qbPollingMock.startMaindataPolling.mockReturnValue(poll$);
    serverStoreMock.currentServerId.set('server-1');
    await createComponent();
    poll$.next({ torrents: { a: {} } });
    expect(prune).not.toHaveBeenCalled();
    poll$.next({ full_update: true, torrents: { a: {}, b: {} } });
    expect(prune.mock.calls).toEqual([[new Set(['a', 'b']), 'server-1']]);
  });

  describe('overview', () => {
    const q = (selector: string) => fixture.nativeElement.querySelector(selector);
    const goTo = async (view: string) => {
      route.next(convertToParamMap({ view }));
      await fixture.whenStable();
    };

    it('takes the place of the list and its filters; the polling stays', async () => {
      serverStoreMock.currentServerId.set('a');
      await createComponent();
      expect(q('app-status')).not.toBeNull();
      expect(q('app-grid')).not.toBeNull();

      await goTo('overview');

      expect(q('app-grid')).toBeNull();
      expect(q('app-button-bar')).toBeNull();
      expect(q('app-overview-top-bar')).not.toBeNull();
      expect(q('app-status')).toBeNull();
      expect(q('app-view-nav')).not.toBeNull();
      expect(loadFilters).toHaveBeenCalledTimes(1);
      expect(qbPollingMock.startMaindataPolling).toHaveBeenCalledTimes(1);
    });

    it.each([false, true])('has the bottom bar only with the list (phone: %s)', async (phone) => {
      platform.isPhone.set(phone);
      await createComponent();
      expect(q('footer').children).toHaveLength(1);
      for (const view of ['overview', 'rss']) {
        await goTo(view);
        expect(q('footer').children).toHaveLength(0);
      }
    });

    it('collects the speeds in every view', async () => {
      const poll$ = new Subject<unknown>();
      qbPollingMock.startMaindataPolling.mockReturnValue(poll$);
      serverStoreMock.currentServerId.set('a');
      await createComponent();
      poll$.next({ server_state: { dl_info_speed: 5 } });
      await goTo('rss');
      vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
      poll$.next({});
      vi.restoreAllMocks();
      expect(
        TestBed.inject(SpeedHistoryService)
          .samples()
          .map((s) => s.down),
      ).toEqual([5, 5]);
    });

    it('drops the selection, which the menu commands would act on', async () => {
      await createComponent();
      expect(listState.clearSelection).not.toHaveBeenCalled();
      await goTo('overview');
      expect(listState.clearSelection).toHaveBeenCalledTimes(1);
    });

    it('has no add button on a phone, and back leads to the list', async () => {
      platform.isPhone.set(true);
      await createComponent();
      const back = TestBed.inject(BackService);
      expect(back.back()).toBe(false);
      await goTo('overview');
      expect(q('.bb-fab')).toBeNull();
      expect(back.back()).toBe(true);
      expect(commandEmit).toHaveBeenCalledWith({
        type: 'UI_VIEW_SELECT',
        viewId: 'torrent-list',
      });
    });
  });

  it('has a sidebar of its own on the RSS view, and tells the store that it is open', async () => {
    await createComponent();
    const open = connectRss.mock.lastCall![0] as () => boolean;
    expect(open()).toBe(false);
    route.next(convertToParamMap({ view: 'rss' }));
    await fixture.whenStable();
    const q = (selector: string) => fixture.nativeElement.querySelector(selector);
    expect(open()).toBe(true);
    expect(q('app-rss-top-bar')).not.toBeNull();
    expect(q('app-rss-sidebar')).not.toBeNull();
    expect(q('app-status')).toBeNull();
    expect(q('app-grid')).toBeNull();
    expect(q('.bb-fab')).toBeNull();
  });

  it('should create', async () => {
    await createComponent();
    expect(component).toBeTruthy();
  });

  describe('theme', () => {
    it('should be the effectiveMode signal from ThemeService', async () => {
      await createComponent();
      expect(component.theme).toBe(themeMock.effectiveMode);
    });
  });

  describe('currentServer', () => {
    it('should be the currentServer signal from ServerStoreService', async () => {
      await createComponent();
      expect(component.currentServer).toBe(serverStoreMock.currentServer);
    });
  });

  describe('serverState', () => {
    it('should be null initially', async () => {
      await createComponent();
      expect(component.serverState()).toBeNull();
    });

    it('shows the link state in the dot while reconnecting, then qBittorrent status again', async () => {
      const poll$ = new Subject<any>();
      qbPollingMock.startMaindataPolling.mockReturnValue(poll$);
      serverStoreMock.currentServerId.set('server-1');
      await createComponent();
      poll$.next({ server_state: { connection_status: 'connected' } });
      expect(component.statusDotClass()).toBe('connected');

      qbPollingMock.linkState.set('reconnecting');
      expect(component.statusDotClass()).toBe('reconnecting');

      qbPollingMock.linkState.set('connected');
      expect(component.statusDotClass()).toBe('connected');
    });

    it('keeps the connection status when the page is recreated for the same server', async () => {
      const poll$ = new Subject<any>();
      qbPollingMock.startMaindataPolling.mockReturnValue(poll$);
      serverStoreMock.currentServerId.set('server-1');
      await createComponent();
      poll$.next({ server_state: { connection_status: 'connected' } });
      expect(component.connectionStatus()).toBe('connected');

      // Leaving for the settings pages destroys the page; coming back recreates it while
      // polling resumes without resending the unchanged connection status.
      fixture.destroy();
      fixture = TestBed.createComponent(Main);
      component = fixture.componentInstance;
      fixture.detectChanges();

      expect(component.connectionStatus()).toBe('connected');
    });

    it('forgets the connection status when another server is polled', async () => {
      const poll$ = new Subject<any>();
      qbPollingMock.startMaindataPolling.mockReturnValue(poll$);
      serverStoreMock.currentServerId.set('server-1');
      await createComponent();
      poll$.next({ server_state: { connection_status: 'connected' } });

      serverStoreMock.currentServerId.set('server-2');
      fixture.detectChanges();

      expect(component.connectionStatus()).toBe('offline');
    });
  });

  describe('polling', () => {
    it('should start polling the new server on switch', async () => {
      await createComponent();
      expect(qbPollingMock.startMaindataPolling).not.toHaveBeenCalled();

      serverStoreMock.currentServerId.set('server-1');
      fixture.detectChanges();

      expect(qbPollingMock.startMaindataPolling).toHaveBeenCalledWith('server-1');
    });

    it('should start polling again on a subsequent switch to another server', async () => {
      await createComponent();

      serverStoreMock.currentServerId.set('server-1');
      fixture.detectChanges();

      serverStoreMock.currentServerId.set('server-2');
      fixture.detectChanges();

      expect(qbPollingMock.startMaindataPolling).toHaveBeenCalledTimes(2);
      expect(qbPollingMock.startMaindataPolling).toHaveBeenLastCalledWith('server-2');
    });

    // Clearing the store on a fresh start (vs. resuming the same server) is QbPollingService's
    // call, not Main's - it is the only thing that knows whether a restart is a genuine reset
    // or a same-server resume. See QbPollingService's own spec for that coverage.
    it('should never clear the torrent store itself', async () => {
      await createComponent();

      serverStoreMock.currentServerId.set('server-1');
      fixture.detectChanges();

      serverStoreMock.currentServerId.set('server-2');
      fixture.detectChanges();

      expect(torrentStoreMock.clear).not.toHaveBeenCalled();
    });
  });

  describe('layout', () => {
    const q = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
    const resize = (width: number) => {
      FakeResizeObserver.resizeAll(width);
      fixture.detectChanges();
    };

    it('renders the grid for grid view', async () => {
      await createComponent();
      expect(q('app-grid')).not.toBeNull();
      expect(q('app-torrent-card-list')).toBeNull();
      expect(q('app-card-sort')).toBeNull();
    });

    it('renders cards with a sort control for cards view', async () => {
      listState.view.set('cards');
      await createComponent();
      expect(q('app-torrent-card-list')).not.toBeNull();
      expect(q('app-card-sort')).not.toBeNull();
      expect(q('app-grid')).toBeNull();
    });

    it('phone renders the phone top bar instead of the button bar', async () => {
      platform.isPhone.set(true);
      listState.view.set('cards');
      await createComponent();
      expect(q('app-phone-top-bar')).not.toBeNull();
      expect(q('app-button-bar')).toBeNull();
      expect(q('app-card-sort')).toBeNull();
    });

    it('phone shows the add button, which opens a sheet with file and link', async () => {
      platform.isPhone.set(true);
      await createComponent();
      expect(component.addSheetOpen()).toBe(false);

      q('.bb-fab').click();

      expect(component.addSheetOpen()).toBe(true);
      expect(commandEmit).not.toHaveBeenCalled();
      expect(component.addEntries.map((e) => e.kind === 'item' && e.action)).toEqual([
        { type: 'UI_ADD_TORRENT', mode: 'file' },
        { type: 'UI_ADD_TORRENT', mode: 'link' },
      ]);
    });

    it('docks the sidebar on a wide page', async () => {
      await createComponent();
      resize(1400);
      expect(q('aside').classList).not.toContain('bb-sidebar--drawer');
      expect(q('.bb-hamburger')).toBeNull();
    });

    it('drawer opens from the hamburger and closes on backdrop', async () => {
      await createComponent();
      resize(900);
      expect(q('aside').classList).toContain('bb-sidebar--drawer');

      q('.bb-hamburger').click();
      fixture.detectChanges();
      expect(q('aside').classList).toContain('bb-sidebar--open');

      q('.bb-drawer-backdrop').click();
      fixture.detectChanges();
      expect(q('aside').classList).not.toContain('bb-sidebar--open');
    });

    it('drawer closes on Escape and with its close button', async () => {
      await createComponent();
      resize(900);
      component.drawerOpen.set(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(component.drawerOpen()).toBe(false);

      component.drawerOpen.set(true);
      fixture.detectChanges();
      q('.bb-drawer-close').click();
      expect(component.drawerOpen()).toBe(false);
    });

    it('selection mode swaps in the selection header and action bar', async () => {
      listState.view.set('cards');
      await createComponent();
      listState.selectionMode.set(true);
      fixture.detectChanges();
      expect(q('app-selection-header')).not.toBeNull();
      expect(q('app-selection-action-bar')).not.toBeNull();
      expect(q('app-button-bar')).toBeNull();
      expect(q('app-server-state')).toBeNull();
    });

    it('the server name in the sidebar opens the server picker', async () => {
      await createComponent();
      openModal.mockClear();
      await component.openServerPicker();
      expect(openModal).toHaveBeenCalledWith(expect.any(Function), { kind: 'form' });
    });

    it('phone shows the phone status bar in the footer', async () => {
      platform.isPhone.set(true);
      await createComponent();
      expect(q('app-phone-status-bar')).not.toBeNull();
      expect(q('app-server-state')).toBeNull();
    });
  });

  describe('back button', () => {
    const back = () => TestBed.inject(BackService).back();

    it('closes the drawer', async () => {
      platform.isPhone.set(true);
      await createComponent();
      expect(back()).toBe(false);
      component.drawerOpen.set(true);
      fixture.detectChanges();
      expect(back()).toBe(true);
      expect(component.drawerOpen()).toBe(false);
    });

    it('ends the selection', async () => {
      listState.selectionMode.set(true);
      await createComponent();
      expect(back()).toBe(true);
      expect(listState.clearSelection).toHaveBeenCalledOnce();
    });

    it('leaves the drawer open when Escape was for a dialog', async () => {
      platform.isPhone.set(true);
      await createComponent();
      vi.spyOn(TestBed.inject(NgbModal), 'hasOpenModals').mockReturnValue(true);
      component.drawerOpen.set(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(component.drawerOpen()).toBe(true);
    });
  });
});
