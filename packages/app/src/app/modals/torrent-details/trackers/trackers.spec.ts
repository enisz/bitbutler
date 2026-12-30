import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NumberColumnFilter } from '../../../components/column-filters/number-column-filter/number-column-filter';
import { SetColumnFilter } from '../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { QbTorrentTracker } from '../../../models/qbittorrent.model';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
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
    mockSettingsService = {
      load: vi.fn().mockResolvedValue({ columnState: [] }),
      save: vi.fn().mockResolvedValue(undefined),
    };
    mockContextMenuService = { open: vi.fn() };
    mockGridContextMenuService = {
      buildHeaderMenu: vi.fn().mockReturnValue([]),
      copyToClipboard: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [Trackers],
      providers: [
        {
          provide: TorrentDetailsDataService,
          useValue: { trackers: signal<QbTorrentTracker[]>([]), trackersLoading: signal(true) },
        },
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
