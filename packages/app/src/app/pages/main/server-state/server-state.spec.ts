import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService } from '../../../services/filter.service';
import { GridViewStoreService } from '../../../services/grid-view-store.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { StatusBarSettingsService } from '../../../services/status-bar-settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { ServerState } from './server-state';

describe('ServerState', () => {
  let component: ServerState;
  let fixture: ComponentFixture<ServerState>;
  let commandBusEmit: ReturnType<typeof vi.fn>;
  let selectedSignal: ReturnType<typeof signal<any[]>>;
  let filteredCountSignal: ReturnType<typeof signal<number>>;
  let view: ReturnType<typeof signal<'grid' | 'cards'>>;
  let filtered: ReturnType<typeof signal<any[]>>;
  let onPoll$: Subject<void>;
  let isPaused$: BehaviorSubject<boolean>;
  let linkState: ReturnType<typeof signal<'connected' | 'reconnecting'>>;
  let mockPauseToken: symbol;
  let mockPause: ReturnType<typeof vi.fn>;
  let mockResume: ReturnType<typeof vi.fn>;

  function setState(value: any): void {
    fixture.componentRef.setInput('state', value);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    commandBusEmit = vi.fn();
    selectedSignal = signal<any[]>([]);
    filteredCountSignal = signal<number>(0);
    view = signal<'grid' | 'cards'>('grid');
    filtered = signal<any[]>([{}, {}, {}]);
    onPoll$ = new Subject<void>();
    isPaused$ = new BehaviorSubject<boolean>(false);
    linkState = signal<'connected' | 'reconnecting'>('connected');
    mockPauseToken = Symbol('test-pause-token');
    mockPause = vi.fn().mockReturnValue(mockPauseToken);
    mockResume = vi.fn();

    await TestBed.configureTestingModule({
      imports: [ServerState],
      providers: [
        { provide: SelectionStoreService, useValue: { selected: selectedSignal } },
        { provide: TorrentListStateService, useValue: { view } },
        { provide: FilterService, useValue: { filtered } },
        { provide: GridViewStoreService, useValue: { filteredCount: filteredCountSignal } },
        {
          provide: StatusBarSettingsService,
          useValue: { asObservable: vi.fn().mockReturnValue(new Subject().asObservable()) },
        },
        {
          provide: QbPollingService,
          useValue: {
            onPoll$: onPoll$.asObservable(),
            getPollingInterval: () => 2000,
            isPaused$: isPaused$.asObservable(),
            linkState,
            pause: mockPause,
            resume: mockResume,
          },
        },
        { provide: CommandBusService, useValue: { emit: commandBusEmit } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ServerState);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows reconnecting instead of the last network status while the link is down', () => {
    component.connectionStatus.set('connected');
    expect(component.displayStatus()).toBe('connected');
    expect(component.statusKey()).toBe('pages.main.server-state.status.connected');
    linkState.set('reconnecting');
    expect(component.displayStatus()).toBe('reconnecting');
    linkState.set('connected');
    expect(component.displayStatus()).toBe('connected');
  });

  describe('initial signal values', () => {
    it('should start with diskSpace of 0n', () => {
      expect(component.diskSpace()).toBe(0n);
    });

    it('should start with dlSpeed of 0n', () => {
      expect(component.dlSpeed()).toBe(0n);
    });

    it('should start with upSpeed of 0n', () => {
      expect(component.upSpeed()).toBe(0n);
    });

    it('should start with dlLimit of 0n', () => {
      expect(component.dlLimit()).toBe(0n);
    });

    it('should start with upLimit of 0n', () => {
      expect(component.upLimit()).toBe(0n);
    });

    it('should start with allTimeDl of 0n', () => {
      expect(component.allTimeDl()).toBe(0n);
    });

    it('should start with allTimeUl of 0n', () => {
      expect(component.allTimeUl()).toBe(0n);
    });

    it('should start with dhtNodes of 0', () => {
      expect(component.dhtNodes()).toBe(0);
    });

    it('should start with connectionStatus of offline', () => {
      expect(component.connectionStatus()).toBe('offline');
    });

    it('should start with sessionRatio of 0.00', () => {
      expect(component.sessionRatio()).toBe('0.00');
    });

    it('should start with globalRatio of 0.00', () => {
      expect(component.globalRatio()).toBe('0.00');
    });

    it('should start with useAltSpeedLimits false', () => {
      expect(component.useAltSpeedLimits()).toBe(false);
    });

    it('should start with pollingInterval derived from polling service', () => {
      expect(component.pollingInterval()).toBe('2');
    });
  });

  describe('state updates', () => {
    describe('when state is null', () => {
      beforeEach(() => {
        setState({ free_space_on_disk: 999, dht_nodes: 42 });
        setState(null);
      });

      it('should reset diskSpace to 0n', () => {
        expect(component.diskSpace()).toBe(0n);
      });

      it('should reset dlSpeed to 0n', () => {
        expect(component.dlSpeed()).toBe(0n);
      });

      it('should reset upSpeed to 0n', () => {
        expect(component.upSpeed()).toBe(0n);
      });

      it('should reset allTimeDl to 0n', () => {
        expect(component.allTimeDl()).toBe(0n);
      });

      it('should reset allTimeUl to 0n', () => {
        expect(component.allTimeUl()).toBe(0n);
      });

      it('should reset dhtNodes to 0', () => {
        expect(component.dhtNodes()).toBe(0);
      });

      it('should reset connectionStatus to offline', () => {
        expect(component.connectionStatus()).toBe('offline');
      });

      it('should reset sessionRatio to 0.00', () => {
        expect(component.sessionRatio()).toBe('0.00');
      });

      it('should reset globalRatio to 0.00', () => {
        expect(component.globalRatio()).toBe('0.00');
      });

      it('should reset useAltSpeedLimits to false', () => {
        expect(component.useAltSpeedLimits()).toBe(false);
      });
    });

    describe('bigint fields', () => {
      it('should apply free_space_on_disk to diskSpace', () => {
        setState({ free_space_on_disk: 1024 });
        expect(component.diskSpace()).toBe(1024n);
      });

      it('should apply dl_info_speed to dlSpeed', () => {
        setState({ dl_info_speed: 5000 });
        expect(component.dlSpeed()).toBe(5000n);
      });

      it('should apply up_info_speed to upSpeed', () => {
        setState({ up_info_speed: 3000 });
        expect(component.upSpeed()).toBe(3000n);
      });

      it('should apply dl_rate_limit to dlLimit', () => {
        setState({ dl_rate_limit: 100000 });
        expect(component.dlLimit()).toBe(100000n);
      });

      it('should apply up_rate_limit to upLimit', () => {
        setState({ up_rate_limit: 50000 });
        expect(component.upLimit()).toBe(50000n);
      });

      it('should apply alltime_dl to allTimeDl', () => {
        setState({ alltime_dl: 1_000_000 });
        expect(component.allTimeDl()).toBe(1_000_000n);
      });

      it('should apply alltime_ul to allTimeUl', () => {
        setState({ alltime_ul: 500_000 });
        expect(component.allTimeUl()).toBe(500_000n);
      });

      it('should truncate fractional values for bigint fields', () => {
        setState({ free_space_on_disk: 1024.9 });
        expect(component.diskSpace()).toBe(1024n);
      });

      it('should skip bigint fields that are null', () => {
        setState({ free_space_on_disk: 999 });
        setState({ free_space_on_disk: null });
        expect(component.diskSpace()).toBe(999n);
      });
    });

    describe('connection_status', () => {
      it('should update connectionStatus when present', () => {
        setState({ connection_status: 'connected' });
        expect(component.connectionStatus()).toBe('connected');
      });

      it('should fall back to offline when connection_status is falsy', () => {
        setState({ connection_status: '' });
        expect(component.connectionStatus()).toBe('offline');
      });

      it('should not update connectionStatus when key is absent', () => {
        setState({ connection_status: 'firewalled' });
        setState({});
        expect(component.connectionStatus()).toBe('firewalled');
      });
    });

    describe('dht_nodes', () => {
      it('should update dhtNodes when present', () => {
        setState({ dht_nodes: 128 });
        expect(component.dhtNodes()).toBe(128);
      });

      it('should fall back to 0 when dht_nodes is falsy', () => {
        setState({ dht_nodes: 0 });
        expect(component.dhtNodes()).toBe(0);
      });
    });

    describe('global_ratio', () => {
      it('should update globalRatio when present', () => {
        setState({ global_ratio: '1.23' });
        expect(component.globalRatio()).toBe('1.23');
      });

      it('should fall back to 0.00 when global_ratio is falsy', () => {
        setState({ global_ratio: '' });
        expect(component.globalRatio()).toBe('0.00');
      });
    });

    describe('use_alt_speed_limits', () => {
      it('should set useAltSpeedLimits true when present and truthy', () => {
        setState({ use_alt_speed_limits: true });
        expect(component.useAltSpeedLimits()).toBe(true);
      });

      it('should set useAltSpeedLimits false when present and false', () => {
        setState({ use_alt_speed_limits: true });
        setState({ use_alt_speed_limits: false });
        expect(component.useAltSpeedLimits()).toBe(false);
      });
    });

    describe('sessionRatio', () => {
      it('should calculate ratio as ul/dl when dl_info_data > 0', () => {
        setState({ dl_info_data: 1000, up_info_data: 500 });
        expect(component.sessionRatio()).toBe('0.50');
      });

      it('should set sessionRatio to 0.00 when dl_info_data is 0', () => {
        setState({ dl_info_data: 0, up_info_data: 500 });
        expect(component.sessionRatio()).toBe('0.00');
      });

      it('should set sessionRatio to 0.00 when dl_info_data is absent', () => {
        setState({});
        expect(component.sessionRatio()).toBe('0.00');
      });

      it('should produce ratio greater than 1 when ul exceeds dl', () => {
        setState({ dl_info_data: 100, up_info_data: 300 });
        expect(component.sessionRatio()).toBe('3.00');
      });
    });
  });

  describe('toggleAlternativeSpeedLimit', () => {
    it('should emit TRANSFER_LIMIT_ALTERNATIVE_TOGGLE command', () => {
      component.toggleAlternativeSpeedLimit();
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' });
    });
  });

  describe('setGlobalTransferLimit', () => {
    it('should emit UI_LIMIT_TRANSFER command with global target', () => {
      component.setGlobalTransferLimit();
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'UI_LIMIT_TRANSFER', target: 'global' });
    });
  });

  describe('setGlobalShareLimit', () => {
    it('emits UI_LIMIT_SHARE with global target', () => {
      component.setGlobalShareLimit();
      expect(commandBusEmit).toHaveBeenCalledWith({
        type: 'UI_LIMIT_SHARE',
        target: 'global',
      });
    });
  });

  describe('selectedCount', () => {
    it('should reflect the number of selected torrents', () => {
      selectedSignal.set([{ hash: 'abc' }, { hash: 'def' }] as any);
      fixture.detectChanges();
      expect(component.selectedCount()).toBe(2);
    });

    it('should return 0 when selection is empty', () => {
      selectedSignal.set([]);
      fixture.detectChanges();
      expect(component.selectedCount()).toBe(0);
    });
  });

  describe('filteredCount', () => {
    it('should reflect the filtered torrent count from the grid view store', () => {
      filteredCountSignal.set(42);
      fixture.detectChanges();
      expect(component.filteredCount()).toBe(42);
    });
  });

  describe('selection widget total', () => {
    it('the selection widget uses the grid count in grid view', () => {
      filteredCountSignal.set(7);
      expect(component.filteredCount()).toBe(7);
    });

    it('the selection widget counts the shown cards in cards view', () => {
      view.set('cards');
      filteredCountSignal.set(7);
      expect(component.filteredCount()).toBe(3);
      filtered.set([{}]);
      expect(component.filteredCount()).toBe(1);
    });
  });

  describe('isPaused', () => {
    it('should start as false', () => {
      expect(component.isPaused()).toBe(false);
    });

    it('should reflect true when isPaused$ emits true', () => {
      isPaused$.next(true);
      fixture.detectChanges();
      expect(component.isPaused()).toBe(true);
    });
  });

  describe('togglePolling', () => {
    it('should call pollingService.pause() when not paused', () => {
      component.togglePolling();
      expect(mockPause).toHaveBeenCalledOnce();
    });

    it('should call pollingService.resume() with the stored token when paused', () => {
      component.togglePolling(); // pause — stores token
      isPaused$.next(true);
      fixture.detectChanges();
      component.togglePolling(); // resume
      expect(mockResume).toHaveBeenCalledWith(mockPauseToken);
    });

    it('should not call resume() if there is no stored token', () => {
      isPaused$.next(true); // force paused state without calling pause()
      fixture.detectChanges();
      component.togglePolling();
      expect(mockResume).not.toHaveBeenCalled();
    });
  });
});
