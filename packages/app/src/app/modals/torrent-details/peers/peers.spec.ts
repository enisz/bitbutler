import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NumberColumnFilter } from '../../../components/column-filters/number-column-filter/number-column-filter';
import { SetColumnFilter } from '../../../components/column-filters/set-column-filter/set-column-filter';
import { SizeColumnFilter } from '../../../components/column-filters/size-column-filter/size-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { QbTorrentPeer } from '../../../models/torrent.model';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PeerBanService } from '../../../services/peer-ban.service';
import { PeersGridSettingsService } from '../../../services/peers-grid.settings.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { Peers } from './peers';

function findItem(
  entries: ContextMenuEntry[],
  id: string,
): Extract<ContextMenuEntry, { kind: 'item' }> | undefined {
  for (const entry of entries) {
    if (entry.kind === 'item' && entry.id === id) return entry;
    if (entry.kind === 'submenu') {
      const found = findItem(entry.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

describe('Peers', () => {
  const view = signal<'grid' | 'cards'>('grid');
  const torrent = signal<unknown>(null);
  const ban = vi.fn();
  let component: Peers;
  let fixture: ComponentFixture<Peers>;
  let mockSettingsService: { load: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  let mockModalLauncher: { open: ReturnType<typeof vi.fn> };
  let mockContextMenuService: { open: ReturnType<typeof vi.fn> };
  let mockGridContextMenuService: {
    buildHeaderMenu: ReturnType<typeof vi.fn>;
    copyToClipboard: ReturnType<typeof vi.fn>;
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

  beforeEach(async () => {
    view.set('grid');
    torrent.set(null);
    ban.mockReset();
    mockSettingsService = {
      load: vi.fn().mockResolvedValue({ columnState: [] }),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mockModalLauncher = { open: vi.fn() };
    mockContextMenuService = { open: vi.fn() };
    mockGridContextMenuService = {
      buildHeaderMenu: vi.fn().mockReturnValue([]),
      copyToClipboard: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Peers],
      providers: [
        {
          provide: TorrentDetailsDataService,
          useValue: {
            peers: signal<QbTorrentPeer[]>([]),
            peersLoading: signal(true),
            torrent,
            hash: signal('h1'),
          },
        },
        { provide: TorrentListStateService, useValue: { view } },
        { provide: PeerBanService, useValue: { ban } },
        { provide: ThemeService, useValue: { effectiveMode: signal('light') } },
        { provide: PeersGridSettingsService, useValue: mockSettingsService },
        { provide: ModalLauncherService, useValue: mockModalLauncher },
        { provide: ContextMenuService, useValue: mockContextMenuService },
        { provide: GridContextMenuService, useValue: mockGridContextMenuService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Peers);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should start with loading = true', () => {
    expect(component.loading).toBe(true);
  });

  it('should start with an empty peers list', () => {
    expect(component.peers).toHaveLength(0);
  });

  it('should have column definitions', () => {
    expect(component.colDefs.length).toBeGreaterThan(0);
  });

  it('should have grid options defined', () => {
    expect(component.gridOptions).toBeDefined();
  });

  describe('adding and banning', () => {
    const q = (id: string) =>
      fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;

    it('opens the editor for the torrent', async () => {
      const componentRef = { setInput: vi.fn() };
      mockModalLauncher.open.mockReturnValue({ componentRef, result: Promise.resolve() });
      fixture.detectChanges();
      q('peers-add')!.click();
      await vi.waitFor(() => expect(mockModalLauncher.open).toHaveBeenCalled());
    });

    it.each([
      [{ is_private: true }, 'downloading', 'private'],
      [{}, 'checkingDL', 'checking'],
      [{}, 'queuedUP', 'queued'],
    ])('tells why no peer can be added: %o %s', (properties, state, reason) => {
      torrent.set({ data: { state }, properties });
      fixture.detectChanges();
      expect(q('peers-add')!.disabled).toBe(true);
      expect(q('peers-blocked')!.textContent).toContain(`add-blocked.${reason}`);
    });

    it('can add peers to any other torrent', () => {
      torrent.set({ data: { state: 'stalledDL' }, properties: { is_private: false } });
      fixture.detectChanges();
      expect(q('peers-add')!.disabled).toBe(false);
      expect(q('peers-blocked')).toBeNull();
    });

    it('bans from the menu of a row, if it has an address', () => {
      const menuOf = (ip: string) => {
        component.gridOptions.onCellContextMenu!({ data: { ip, port: 1 } } as never);
        return findItem(mockContextMenuService.open.mock.lastCall![0].items, 'peer.ban');
      };
      (menuOf('1.2.3.4')!.action as () => void)();
      expect(ban).toHaveBeenCalledWith('1.2.3.4');
      expect(menuOf('')).toBeUndefined();
    });
  });

  describe('data service sync', () => {
    it('reflects updates to the data service peers and loading signals', () => {
      const dataService = TestBed.inject(TorrentDetailsDataService) as unknown as {
        peers: ReturnType<typeof signal<QbTorrentPeer[]>>;
        peersLoading: ReturnType<typeof signal<boolean>>;
      };
      const peer: QbTorrentPeer = {
        ip: '10.0.0.1',
        port: 51413,
        client: 'qBittorrent',
        dl_speed: 0,
        up_speed: 0,
        progress: 0,
        downloaded: 0,
        uploaded: 0,
        relevance: 0,
        flags: '',
        flags_desc: '',
        connection: 'BT',
        files: '',
      };

      dataService.peers.set([peer]);
      dataService.peersLoading.set(false);
      fixture.detectChanges();

      expect(component.peers).toEqual([peer]);
      expect(component.loading).toBe(false);
    });
  });

  describe('column definitions', () => {
    it('every column has a colId', () => {
      expect(component.colDefs.every((c) => !!c.colId)).toBe(true);
    });

    it('colIds cover all expected fields', () => {
      const colIds = component.colDefs.map((c) => c.colId);
      expect(colIds).toEqual(
        expect.arrayContaining([
          'country_code',
          'country',
          'ip',
          'port',
          'connection',
          'flags',
          'client',
          'progress',
          'progress_percentage',
          'progress_raw',
          'dl_speed',
          'dl_speed_raw',
          'up_speed',
          'up_speed_raw',
          'downloaded',
          'downloaded_raw',
          'uploaded',
          'uploaded_raw',
          'relevance',
          'files',
        ]),
      );
    });

    it('assigns TextColumnFilter to ip and flags', () => {
      for (const colId of ['ip', 'flags']) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(TextColumnFilter);
      }
    });

    it('assigns NumberColumnFilter to port, relevance, and the percentage/raw columns', () => {
      const numberFilterCols = [
        'port',
        'relevance',
        'progress_percentage',
        'progress_raw',
        'dl_speed_raw',
        'up_speed_raw',
        'downloaded_raw',
        'uploaded_raw',
      ];
      for (const colId of numberFilterCols) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(NumberColumnFilter);
      }
    });

    it('assigns SizeColumnFilter to dl_speed, up_speed, downloaded, and uploaded', () => {
      for (const colId of ['dl_speed', 'up_speed', 'downloaded', 'uploaded']) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(SizeColumnFilter);
      }
    });

    it('assigns SetColumnFilter to country, connection, and client', () => {
      for (const colId of ['country', 'connection', 'client']) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(SetColumnFilter);
      }
    });

    it('has no filter on country_code, progress, and files', () => {
      for (const colId of ['country_code', 'progress', 'files']) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(false);
      }
    });

    it('the new percentage/raw columns start hidden', () => {
      const hiddenCols = [
        'progress_percentage',
        'progress_raw',
        'dl_speed_raw',
        'up_speed_raw',
        'downloaded_raw',
        'uploaded_raw',
      ];
      for (const colId of hiddenCols) {
        expect(component.colDefs.find((c) => c.colId === colId)?.hide).toBe(true);
      }
    });
  });

  it('restores the saved columns', async () => {
    const columnState = [{ colId: 'ip', hide: false }];
    mockSettingsService.load.mockResolvedValue({ columnState });
    const applyColumnState = vi.fn();
    component.onGridReady({ api: { applyColumnState } } as any);
    await vi.waitFor(() =>
      expect(applyColumnState).toHaveBeenCalledWith({ state: columnState, applyOrder: true }),
    );
  });

  describe('row context menu', () => {
    function makeEvent(overrides: Record<string, any> = {}) {
      return {
        data: { ip: '192.168.1.1', port: 6881, client: 'qBittorrent', ...overrides },
        value: overrides['ip'] ?? '192.168.1.1',
        colDef: { headerName: 'IP' },
      };
    }

    it('opens context menu via contextMenuService when a cell is right-clicked', () => {
      component.gridOptions.onCellContextMenu?.(makeEvent() as any);
      expect(mockContextMenuService.open).toHaveBeenCalled();
    });

    it('row menu contains copy.cellValue and copy.json', () => {
      const menu = (component as any).buildRowMenu(makeEvent());
      expect(findItem(menu, 'copy.cellValue')).toBeDefined();
      expect(findItem(menu, 'copy.json')).toBeDefined();
    });

    it('copy.cellValue action delegates to gridContextMenuService.copyToClipboard', () => {
      const event = { ...makeEvent(), value: 'cell-value' };
      const menu = (component as any).buildRowMenu(event);
      (findItem(menu, 'copy.cellValue')!.action as () => void)();
      expect(mockGridContextMenuService.copyToClipboard).toHaveBeenCalledWith('cell-value', 'IP');
    });

    it('copy.json action delegates to gridContextMenuService.copyToClipboard', () => {
      const event = makeEvent();
      const menu = (component as any).buildRowMenu(event);
      (findItem(menu, 'copy.json')!.action as () => void)();
      expect(mockGridContextMenuService.copyToClipboard).toHaveBeenCalledWith(
        JSON.stringify(event.data, null, 2),
        'pages.main.grid.context-menu.field.row-as-json',
      );
    });
  });

  describe('peer details', () => {
    const row = { ip: '10.0.0.1', port: 6881 } as QbTorrentPeer;
    let setInput: ReturnType<typeof vi.fn>;
    let close: () => void;

    beforeEach(() => {
      setInput = vi.fn();
      mockModalLauncher.open.mockImplementation(() => ({
        _contentRef: { componentRef: { setInput } },
        result: new Promise<void>((resolve) => (close = resolve)),
      }));
    });

    it('opens on a double click with the peer and the live list', async () => {
      component.gridOptions.onRowDoubleClicked?.({ data: row } as any);
      await vi.waitFor(() => expect(mockModalLauncher.open).toHaveBeenCalledTimes(1));
      expect(setInput).toHaveBeenCalledWith('peer', row);
      expect(setInput).toHaveBeenCalledWith(
        'peers',
        TestBed.inject(TorrentDetailsDataService).peers,
      );
    });

    it('is the first entry of the row menu', async () => {
      component.gridOptions.onCellContextMenu?.({ data: row, colDef: {} } as any);
      const { items } = mockContextMenuService.open.mock.calls[0][0];
      expect(items[0].id).toBe('peer.details');
      items[0].action();
      await vi.waitFor(() => expect(mockModalLauncher.open).toHaveBeenCalledTimes(1));
    });

    it('opens one window for two fast clicks, and again once it was closed', async () => {
      const first = component.openDetails(row);
      await component.openDetails(row);
      await vi.waitFor(() => expect(mockModalLauncher.open).toHaveBeenCalledTimes(1));
      close();
      await first;
      void component.openDetails(row);
      await vi.waitFor(() => expect(mockModalLauncher.open).toHaveBeenCalledTimes(2));
    });
  });

  describe('list view setting', () => {
    const q = (selector: string) => fixture.nativeElement.querySelector(selector);

    it('grid view renders the AG Grid', () => {
      fixture.detectChanges();
      expect(q('ag-grid-angular')).not.toBeNull();
      expect(q('app-peers-list')).toBeNull();
    });

    it('cards view renders the list', () => {
      view.set('cards');
      fixture.detectChanges();
      expect(q('app-peers-list')).not.toBeNull();
      expect(q('ag-grid-angular')).toBeNull();
    });
  });
});
