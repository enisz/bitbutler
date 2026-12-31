import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NumberColumnFilter } from '../../../components/column-filters/number-column-filter/number-column-filter';
import { SetColumnFilter } from '../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { QbTorrentTracker } from '../../../models/qbittorrent.model';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ThemeService } from '../../../services/theme.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TrackerMergeService } from '../../../services/tracker-merge.service';
import { TrackersGridSettingsService } from '../../../services/trackers-grid.settings.service';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { Trackers } from './trackers';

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

describe('Trackers', () => {
  const view = signal<'grid' | 'cards'>('grid');
  let component: Trackers;
  let fixture: ComponentFixture<Trackers>;
  let mockSettingsService: { load: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  let mockContextMenuService: { open: ReturnType<typeof vi.fn>; openAt: ReturnType<typeof vi.fn> };
  const trackersChanged = vi.fn();
  const setInput = vi.fn();
  const launcher = { open: vi.fn() };
  const confirm = { confirm: vi.fn() };
  const toast = { danger: vi.fn(), info: vi.fn() };
  const torrents = { removeTrackers: vi.fn() };
  const trackerMerge = { find: vi.fn(), apply: vi.fn() };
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
    vi.resetAllMocks();
    mockSettingsService = {
      load: vi.fn().mockResolvedValue({ columnState: [] }),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mockContextMenuService = { open: vi.fn(), openAt: vi.fn() };
    mockGridContextMenuService = {
      buildHeaderMenu: vi.fn().mockReturnValue([]),
      copyToClipboard: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Trackers],
      providers: [
        {
          provide: TorrentDetailsDataService,
          useValue: {
            trackers: signal<QbTorrentTracker[]>([]),
            trackersLoading: signal(true),
            trackersChanged,
            hash: () => 'abc',
          },
        },
        { provide: QbService, useValue: { torrents } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
        { provide: ModalLauncherService, useValue: launcher },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        { provide: TrackerMergeService, useValue: trackerMerge },
        { provide: TorrentListStateService, useValue: { view } },
        { provide: ThemeService, useValue: { effectiveMode: signal('light') } },
        { provide: TrackersGridSettingsService, useValue: mockSettingsService },
        { provide: ContextMenuService, useValue: mockContextMenuService },
        { provide: GridContextMenuService, useValue: mockGridContextMenuService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Trackers);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should start with loading = true', () => {
    expect(component.loading).toBe(true);
  });

  it('should start with an empty trackers list', () => {
    expect(component.trackers).toHaveLength(0);
  });

  it('should have column definitions', () => {
    expect(component.colDefs.length).toBeGreaterThan(0);
  });

  it('should have gridOptions defined', () => {
    expect(component.gridOptions).toBeDefined();
  });

  describe('data service sync', () => {
    it('reflects updates to the data service trackers and loading signals', () => {
      const dataService = TestBed.inject(TorrentDetailsDataService) as unknown as {
        trackers: ReturnType<typeof signal<QbTorrentTracker[]>>;
        trackersLoading: ReturnType<typeof signal<boolean>>;
      };
      const tracker: QbTorrentTracker = {
        url: 'http://tracker.example.com',
        status: 0,
        tier: 0,
        num_peers: 0,
        num_seeds: 0,
        num_leeches: 0,
        num_downloaded: 0,
        msg: '',
      };

      dataService.trackers.set([tracker]);
      dataService.trackersLoading.set(false);
      fixture.detectChanges();

      expect(component.trackers).toEqual([tracker]);
      expect(component.loading).toBe(false);
    });
  });

  describe('column definitions', () => {
    it('every column has a colId', () => {
      expect(component.colDefs.every((c) => !!c.colId)).toBe(true);
    });

    it('the status column uses a valueFormatter', () => {
      const statusCol = component.colDefs.find((c) => c.colId === 'status');
      expect(statusCol?.valueFormatter).toBeDefined();
    });

    it('the status valueFormatter returns a translation key string for each known status', () => {
      const statusCol = component.colDefs.find((c) => c.colId === 'status')!;
      const fmt = statusCol.valueFormatter as (p: any) => string;
      expect(fmt({ value: 0 })).toContain('disabled');
      expect(fmt({ value: 1 })).toContain('not-contacted');
      expect(fmt({ value: 2 })).toContain('working');
      expect(fmt({ value: 3 })).toContain('updating');
      expect(fmt({ value: 4 })).toContain('not-working');
    });

    it('colIds cover all expected fields', () => {
      const colIds = component.colDefs.map((c) => c.colId);
      expect(colIds).toEqual(
        expect.arrayContaining([
          'tier',
          'url',
          'status',
          'num_peers',
          'num_seeds',
          'num_leeches',
          'num_downloaded',
          'msg',
        ]),
      );
    });

    it('assigns NumberColumnFilter to tier, num_peers, num_seeds, num_leeches, and num_downloaded', () => {
      const numberFilterCols = ['tier', 'num_peers', 'num_seeds', 'num_leeches', 'num_downloaded'];
      for (const colId of numberFilterCols) {
        expect(component.colDefs.find((c) => c.colId === colId)?.filter).toBe(NumberColumnFilter);
      }
    });

    it('assigns TextColumnFilter to url', () => {
      expect(component.colDefs.find((c) => c.colId === 'url')?.filter).toBe(TextColumnFilter);
    });

    it('assigns SetColumnFilter to status', () => {
      expect(component.colDefs.find((c) => c.colId === 'status')?.filter).toBe(SetColumnFilter);
    });

    it('has no filter on msg', () => {
      expect(component.colDefs.find((c) => c.colId === 'msg')?.filter).toBe(false);
    });
  });

  it('restores the saved columns', async () => {
    const columnState = [{ colId: 'tier', hide: false, width: 70 }];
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
        data: { tier: 0, url: 'http://tracker.example.com', status: 'Working', ...overrides },
        value: overrides['url'] ?? 'http://tracker.example.com',
        colDef: { headerName: 'URL' },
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
      expect(mockGridContextMenuService.copyToClipboard).toHaveBeenCalledWith('cell-value', 'URL');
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

  describe('editing', () => {
    const URL_A = 'http://a.example/x?a=1&b=2';
    const KEY = 'components.modals.torrent-details.trackers';
    const ids = (entries: ContextMenuEntry[]) =>
      entries.flatMap((e) => (e.kind === 'item' ? [e.id] : []));
    const rowMenu = (url: string) => {
      component.gridOptions.onCellContextMenu?.({ data: { url }, colDef: {} } as any);
      return mockContextMenuService.open.mock.calls[0][0].items as ContextMenuEntry[];
    };

    it('offers to edit and remove a real tracker only', () => {
      expect(ids(rowMenu(URL_A))).toEqual(
        expect.arrayContaining(['tracker.edit', 'tracker.remove']),
      );
      mockContextMenuService.open.mockClear();
      expect(ids(rowMenu('** [DHT] **'))).toEqual(['copy.cellValue', 'copy.json']);
    });

    it('opens the menu of a card where it was pressed', () => {
      (component as any).openCardMenu({
        tracker: { url: URL_A },
        event: new MouseEvent('click', { clientX: 5, clientY: 6 }),
      });
      const [x, y, { items }] = mockContextMenuService.openAt.mock.calls[0];
      expect([x, y, ids(items)]).toEqual([
        5,
        6,
        ['tracker.copy', 'tracker.edit', 'tracker.remove'],
      ]);
    });

    it('opens the editor with the present trackers and reads them again when it saved', async () => {
      (TestBed.inject(TorrentDetailsDataService) as any).trackers.set([
        { url: '** [DHT] **' },
        { url: URL_A },
      ]);
      launcher.open.mockReturnValue({
        result: Promise.resolve(),
        _contentRef: { componentRef: { setInput } },
      });
      await component.openEditor(URL_A);
      expect(setInput.mock.calls).toEqual([
        ['hash', 'abc'],
        ['url', URL_A],
        ['known', [URL_A]],
      ]);
      expect(trackersChanged).toHaveBeenCalled();
    });

    it('does nothing when the editor is dismissed', async () => {
      launcher.open.mockReturnValue({ result: Promise.reject(new Error('dismissed')) });
      await component.openEditor();
      expect(trackersChanged).not.toHaveBeenCalled();
    });

    it('removes after a question, which shows the address as text', async () => {
      confirm.confirm.mockResolvedValue(true);
      await component.remove(URL_A);
      expect(confirm.confirm.mock.calls[0][1].data.url).toBe('http://a.example/x?a=1&amp;b=2');
      expect(torrents.removeTrackers).toHaveBeenCalledWith('srv', 'abc', [URL_A], {
        suppressErrors: true,
      });
      expect(trackersChanged).toHaveBeenCalled();
    });

    it('removes nothing without a yes', async () => {
      confirm.confirm.mockResolvedValue(false);
      await component.remove(URL_A);
      expect(torrents.removeTrackers).not.toHaveBeenCalled();
    });

    describe('from a file', () => {
      const parse = vi.fn();
      const add = () =>
        component.addFromFile({
          files: [{ name: 'a.torrent', arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }],
          value: 'x',
        } as any);

      beforeEach(() => {
        (window as any).bitbutler.torrent = { parse };
      });

      it('takes over the trackers of the same torrent', async () => {
        const torrent = { infoHashV1: 'ABC', trackers: [URL_A] };
        const merge = { add: [URL_A] };
        parse.mockResolvedValue({ torrent });
        trackerMerge.find.mockResolvedValue(merge);
        await add();
        expect(trackerMerge.find).toHaveBeenCalledWith('abc', torrent);
        expect(trackerMerge.apply).toHaveBeenCalledWith(merge);
        expect(trackersChanged).toHaveBeenCalled();
      });

      it('refuses the file of another torrent', async () => {
        parse.mockResolvedValue({ torrent: { infoHashV1: 'def' } });
        await add();
        expect(toast.danger).toHaveBeenCalledWith(
          `${KEY}.toast.other-torrent`,
          `${KEY}.toast.file-failed-title`,
        );
        expect(trackerMerge.find).not.toHaveBeenCalled();
      });

      it('says so when the file has nothing new', async () => {
        parse.mockResolvedValue({ torrent: { infoHashV1: 'abc' } });
        trackerMerge.find.mockResolvedValue(null);
        await add();
        expect(toast.info).toHaveBeenCalled();
        expect(trackerMerge.apply).not.toHaveBeenCalled();
      });

      it('reports a file that cannot be read', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        parse.mockResolvedValue({ error: { message: 'not a torrent' } });
        await add();
        expect(toast.danger).toHaveBeenCalledWith(
          'not a torrent',
          `${KEY}.toast.file-failed-title`,
        );
      });
    });
  });

  describe('list view setting', () => {
    const q = (selector: string) => fixture.nativeElement.querySelector(selector);

    it('grid view renders the AG Grid', () => {
      fixture.detectChanges();
      expect(q('ag-grid-angular')).not.toBeNull();
      expect(q('app-trackers-list')).toBeNull();
    });

    it('cards view renders the list', () => {
      view.set('cards');
      fixture.detectChanges();
      expect(q('app-trackers-list')).not.toBeNull();
      expect(q('ag-grid-angular')).toBeNull();
    });
  });
});
