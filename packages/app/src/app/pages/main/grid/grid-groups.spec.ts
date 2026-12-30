import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AllCommunityModule, type GridApi, ModuleRegistry } from 'ag-grid-community';
import { BehaviorSubject } from 'rxjs';
import {
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  TorrentListGridSettings,
} from '../../../models/torrent-list-grid.model';
import { Torrent } from '../../../models/torrent.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { FilterService } from '../../../services/filter.service';
import { GridViewStoreService } from '../../../services/grid-view-store.service';
import { PlatformService } from '../../../services/platform.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentNotesService } from '../../../services/torrent-notes.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { GridContextMenuService } from './context-menu/grid-context-menu.service';
import { Grid } from './grid';
import { GridInlineEditService } from './grid-inline-edit.service';

ModuleRegistry.registerModules([AllCommunityModule]);

const torrent = (hash: string, category: string, patch: Partial<Torrent> = {}): Torrent =>
  ({
    hash,
    name: hash,
    category,
    tags: '',
    tracker: '',
    state: 'uploading',
    progress: 1,
    size: 100,
    dlspeed: 0,
    upspeed: 0,
    added_on: 1,
    ...patch,
  }) as Torrent;

// The real grid: what it does with rows that are not torrents is the point.
describe('Grid with groups', () => {
  let fixture: ComponentFixture<Grid>;
  let api: GridApi<Torrent>;
  let settings$: BehaviorSubject<TorrentListGridSettings>;
  let store: TorrentStoreService;
  let filters: FilterService;
  let listState: TorrentListStateService;
  let selection: SelectionStoreService;
  let bus: CommandBusService;
  const isTouch = signal(false);
  const notes = signal(new Map<string, { text: string }>());
  const contextMenu = { open: vi.fn(), openAt: vi.fn() };

  const settle = async () => {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 5));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 5));
  };
  const rows = () => {
    const ids: string[] = [];
    for (let i = 0; i < api.getDisplayedRowCount(); i++) {
      ids.push(api.getDisplayedRowAtIndex(i)!.id!);
    }
    return ids;
  };
  const change = async (torrents: Record<string, Partial<Torrent>>, removed: string[] = []) => {
    store.applyMaindata({ torrents, torrents_removed: removed } as never);
    await settle();
  };
  const press = async (code: string, init: KeyboardEventInit = {}) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...init }));
    await settle();
  };
  const activate = () =>
    fixture.nativeElement
      .querySelector('ag-grid-angular')
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  const selected = () => selection.selectedHashes().sort();

  beforeEach(async () => {
    isTouch.set(false);
    notes.set(new Map());
    contextMenu.open.mockClear();
    settings$ = new BehaviorSubject<TorrentListGridSettings>({
      ...DEFAULT_TORRENT_LIST_GRID_SETTINGS,
      columnState: [
        { colId: 'name', sort: 'asc', sortIndex: 0 },
        { colId: 'note', sort: null },
        { colId: 'size', sort: null },
      ],
      animateRows: false,
      listGroup: 'category',
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TorrentListGridSettingsService,
          useValue: {
            asObservable: () => settings$.asObservable(),
            update: async (
              mutate: (s: TorrentListGridSettings) => TorrentListGridSettings | null,
            ) => {
              const next = mutate(settings$.value);
              if (next) settings$.next(next);
            },
          },
        },
        {
          provide: PlatformService,
          useValue: { isTouch, isPhone: signal(false), formFactor: signal('desktop') },
        },
        { provide: ContextMenuService, useValue: contextMenu },
        {
          provide: TorrentNotesService,
          useValue: { notes, textOf: (hash: string) => notes().get(hash)?.text ?? '' },
        },
        { provide: QbPollingService, useValue: { pause: vi.fn(), resume: vi.fn() } },
        {
          provide: GridContextMenuService,
          useValue: { buildTorrentMenu: vi.fn().mockResolvedValue([]) },
        },
      ],
    }).overrideComponent(Grid, {
      remove: { providers: [GridContextMenuService, GridInlineEditService] },
      add: {
        providers: [
          {
            provide: GridContextMenuService,
            useValue: { buildTorrentMenu: vi.fn().mockResolvedValue([]) },
          },
          {
            provide: GridInlineEditService,
            useValue: { applyEditableState: vi.fn(), handleCellValueChanged: vi.fn() },
          },
        ],
      },
    });
    store = TestBed.inject(TorrentStoreService);
    filters = TestBed.inject(FilterService);
    listState = TestBed.inject(TorrentListStateService);
    selection = TestBed.inject(SelectionStoreService);
    bus = TestBed.inject(CommandBusService);
    store.applyMaindata({
      full_update: true,
      torrents: {
        b1: torrent('b1', 'Beta'),
        a2: torrent('a2', 'Alpha', { size: 50, upspeed: 7 }),
        n1: torrent('n1', ''),
        a1: torrent('a1', 'Alpha'),
      },
    } as never);
    fixture = TestBed.createComponent(Grid);
    fixture.componentInstance.gridOptions.animateRows = false;
    await settle();
    api = fixture.componentInstance.agGrid.api;
    await settle();
  });

  const all = ['group:Alpha', 'a1', 'a2', 'group:Beta', 'b1', 'group:', 'n1'];

  it('puts the torrents under headings, each sorted like the list', async () => {
    expect(rows()).toEqual(all);
    api.applyColumnState({ state: [{ colId: 'name', sort: 'desc' }] });
    expect(rows()).toEqual(['group:Alpha', 'a2', 'a1', 'group:Beta', 'b1', 'group:', 'n1']);
  });

  it('counts torrents, not rows', () => {
    expect(TestBed.inject(GridViewStoreService).filteredCount()).toBe(4);
  });

  it('hides a heading with nothing under it, for every kind of filter', async () => {
    filters.setSearch('a');
    await settle();
    expect(rows()).toEqual(['group:Alpha', 'a1', 'a2']);
    filters.setSearch('');
    await settle();
    expect(rows()).toEqual(all);
    filters.setSearch('nothing');
    await settle();
    expect(rows()).toEqual([]);
  });

  it('closes and opens a group, and deselects what it hides', async () => {
    selection.setByHashes(['a1', 'b1']);
    await settle();
    await listState.toggleGroup('Alpha');
    await settle();
    expect(rows()).toEqual(['group:Alpha', 'group:Beta', 'b1', 'group:', 'n1']);
    expect(selected()).toEqual(['b1']);
    // The filters still show them.
    expect(TestBed.inject(GridViewStoreService).filteredCount()).toBe(4);
    await listState.toggleGroup('Alpha');
    await settle();
    expect(rows()).toEqual(all);
  });

  it('follows a torrent into another group, a new one too, and keeps it selected', async () => {
    selection.setByHashes(['a2']);
    await settle();
    await change({ a2: { category: 'Gamma' } });
    expect(rows()).toEqual([
      'group:Alpha',
      'a1',
      'group:Beta',
      'b1',
      'group:Gamma',
      'a2',
      'group:',
      'n1',
    ]);
    expect(selected()).toEqual(['a2']);
    await change({}, ['b1']);
    expect(rows()).toEqual(['group:Alpha', 'a1', 'group:Gamma', 'a2', 'group:', 'n1']);
    await change({ c1: torrent('c1', 'Beta') });
    expect(rows().slice(2, 4)).toEqual(['group:Beta', 'c1']);
  });

  it('goes on with the arrow keys from where the selected torrent moved', async () => {
    activate();
    await press('Home');
    expect(selected()).toEqual(['a1']);
    await change({ a1: { category: 'Beta' } });
    await press('ArrowDown');
    expect(selected()).toEqual(['b1']);
  });

  it('the keyboard steps over the headings', async () => {
    activate();
    await press('ArrowDown');
    expect(selected()).toEqual(['a1']);
    await press('ArrowDown');
    await press('ArrowDown');
    expect(selected()).toEqual(['b1']);
    await press('ArrowUp', { shiftKey: true });
    expect(selected()).toEqual(['a2', 'b1']);
    await press('KeyA', { ctrlKey: true });
    expect(selected()).toEqual(['a1', 'a2', 'b1', 'n1']);
  });

  it('a heading is no torrent for the mouse', async () => {
    const { gridOptions } = fixture.componentInstance;
    const emit = vi.spyOn(bus, 'emit');
    const event = { data: { hash: 'group:Alpha' }, node: {} } as never;
    gridOptions.onCellContextMenu!(event);
    gridOptions.onRowDoubleClicked!(event);
    isTouch.set(true);
    gridOptions.onRowClicked!(event);
    await settle();
    expect(contextMenu.open).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
    expect(selected()).toEqual([]);
  });

  it('leaves the pinned torrents out of the groups', async () => {
    settings$.next({ ...settings$.value, pinnedTopHashes: ['a1'] });
    await settle();
    expect(api.getPinnedTopRow(0)?.data?.hash).toBe('a1');
    expect(rows()).toEqual(['group:Alpha', 'a2', 'group:Beta', 'b1', 'group:', 'n1']);
  });

  it('opens the closed group of a torrent to show it', async () => {
    await listState.toggleGroup('Beta');
    await settle();
    bus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'b1' });
    await settle();
    expect(rows()).toEqual(all);
    expect(selected()).toEqual(['b1']);
  });

  it('does not open the group of a torrent that a filter hides', async () => {
    await listState.toggleGroup('Beta');
    filters.setSearch('a');
    await settle();
    bus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'b1' });
    await settle();
    expect(listState.closedGroups().has('Beta')).toBe(true);
    expect(selected()).toEqual([]);
  });

  it('changes and ends the grouping', async () => {
    await listState.setGroup('state');
    await settle();
    expect(rows()).toEqual(['group:completed', 'a1', 'a2', 'b1', 'n1']);
    await listState.setGroup(null);
    await settle();
    expect(rows()).toEqual(['a1', 'a2', 'b1', 'n1']);
    expect(TestBed.inject(GridViewStoreService).filteredCount()).toBe(4);
  });

  describe('the column of the notes', () => {
    const icons = () =>
      [...fixture.nativeElement.querySelectorAll('.ag-row .bb-note-icon')].map((icon) =>
        icon.closest('.ag-row').getAttribute('row-id'),
      );

    beforeEach(async () => {
      await listState.setGroup(null);
      await settle();
    });

    it('has the icon only for torrents with a note, also when it comes later', async () => {
      // The grid has no width here and draws only its first column.
      api.moveColumns(['note'], 0);
      await settle();
      expect(icons()).toEqual([]);
      notes.set(new Map([['b1', { text: 'mine' }]]));
      await settle();
      expect(icons()).toEqual(['b1']);
      notes.set(new Map());
      await settle();
      expect(icons()).toEqual([]);
    });

    it('sorts the torrents with a note first, and again when the notes change', async () => {
      const first = () => rows()[0];
      api.applyColumnState({
        state: [{ colId: 'note', sort: 'asc' }],
        defaultState: { sort: null },
      });
      notes.set(new Map([['n1', { text: 'mine' }]]));
      await settle();
      expect(first()).toBe('n1');
      notes.set(new Map([['a2', { text: 'other' }]]));
      await settle();
      expect(first()).toBe('a2');
    });
  });
});
