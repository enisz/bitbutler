import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import {
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  TorrentListGridSettings,
} from '../../../../models/torrent-list-grid.model';
import { Torrent } from '../../../../models/torrent.model';
import { CommandBusService } from '../../../../services/command-bus.service';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { FilterService } from '../../../../services/filter.service';
import { PlatformService } from '../../../../services/platform.service';
import { SelectionStoreService } from '../../../../services/selection-store.service';
import { TorrentListGridSettingsService } from '../../../../services/torrent-list-grid.settings.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';
import { GridContextMenuService } from '../../grid/context-menu/grid-context-menu.service';
import { CARD_ITEM_SIZE, TorrentCardList, etaLabel } from './torrent-card-list';

function makeTorrent(hash: string, patch: Partial<Torrent> = {}): Torrent {
  return {
    hash,
    name: `torrent ${hash}`,
    state: 'downloading',
    category: '',
    tags: '',
    tracker: '',
    save_path: '/dl',
    added_on: Number(hash.replace(/\D/g, '')) || 0,
    progress: 0.5,
    dlspeed: 0,
    upspeed: 0,
    size: 1000,
    ratio: 0,
    eta: 100,
    ...patch,
  } as Torrent;
}

describe('TorrentCardList', () => {
  let settings$: BehaviorSubject<TorrentListGridSettings>;
  let store: TorrentStoreService;
  let selection: SelectionStoreService;
  let commandBus: CommandBusService;
  let filter: FilterService;
  const isTouch = signal(false);
  const menu = { openAt: vi.fn() };
  const buildTorrentMenu = vi.fn();

  const load = (torrents: Torrent[]) =>
    store.applyMaindata({
      full_update: true,
      torrents: Object.fromEntries(torrents.map((t) => [t.hash, t])),
    } as never);

  const create = () => {
    const fixture = TestBed.createComponent(TorrentCardList);
    fixture.detectChanges();
    return fixture;
  };

  const get = (hash: string) => store.torrentsMap().get(hash) as Torrent;
  const click = (init: MouseEventInit = {}) => new MouseEvent('click', init);
  const setSettings = (patch: Partial<TorrentListGridSettings>) =>
    settings$.next({ ...settings$.value, ...patch });

  beforeEach(() => {
    isTouch.set(false);
    menu.openAt.mockReset();
    buildTorrentMenu.mockReset();
    buildTorrentMenu.mockResolvedValue([{ kind: 'item', id: 'control.start', label: 'start' }]);
    settings$ = new BehaviorSubject<TorrentListGridSettings>({
      ...DEFAULT_TORRENT_LIST_GRID_SETTINGS,
      view: 'cards',
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TorrentListGridSettingsService,
          useValue: {
            asObservable: () => settings$.asObservable(),
            load: () => Promise.resolve(settings$.value),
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
          useValue: { formFactor: signal('desktop'), isTouch, isPhone: signal(false) },
        },
        { provide: ContextMenuService, useValue: menu },
        { provide: GridContextMenuService, useValue: { buildTorrentMenu } },
      ],
    });
    store = TestBed.inject(TorrentStoreService);
    selection = TestBed.inject(SelectionStoreService);
    commandBus = TestBed.inject(CommandBusService);
    filter = TestBed.inject(FilterService);
  });

  describe('grouped', () => {
    const setup = () => {
      load([
        makeTorrent('a1', { category: 'Beta' }),
        makeTorrent('a2', { category: 'Alpha' }),
        makeTorrent('a3', { category: 'Beta' }),
        makeTorrent('a4', { category: 'Alpha' }),
      ]);
      setSettings({ listGroup: 'category' });
      return create();
    };
    const lines = (list: TorrentCardList) =>
      list.rows().map((row) => row.group?.label ?? row.torrent!.hash);
    const key = (code: string, init: KeyboardEventInit = {}) =>
      new KeyboardEvent('keydown', { code, ...init });

    it('shows the headings among the cards', () => {
      expect(lines(setup().componentInstance)).toEqual(['Alpha', 'a4', 'a2', 'Beta', 'a3', 'a1']);
    });

    it('closing a group deselects its torrents, and select all leaves them out', () => {
      const fixture = setup();
      const list = fixture.componentInstance;
      selection.setByHashes(['a4', 'a1']);
      list.toggleGroup('Alpha');
      fixture.detectChanges();
      expect(lines(list)).toEqual(['Alpha', 'Beta', 'a3', 'a1']);
      expect(selection.selectedHashes()).toEqual(['a1']);
      list.selectAll();
      expect(selection.selectedHashes().sort()).toEqual(['a1', 'a3']);
    });

    it('arrows and ranges step over the headings', () => {
      Element.prototype.scrollTo = vi.fn();
      const list = setup().componentInstance;
      list.onClick(get('a2'), click());
      list.onKeyDown(key('ArrowDown'));
      expect(selection.selectedHashes()).toEqual(['a3']);
      list.onKeyDown(key('ArrowUp', { shiftKey: true }));
      expect(selection.selectedHashes().sort()).toEqual(['a2', 'a3']);
    });

    it('opens the closed group of a torrent to show it, but not past a filter', async () => {
      const fixture = setup();
      const list = fixture.componentInstance;
      list.toggleGroup('Alpha');
      fixture.detectChanges();
      filter.setSearch('a1');
      commandBus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'a2' });
      await fixture.whenStable();
      expect(selection.selectedHashes()).toEqual([]);
      filter.setSearch('');
      commandBus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'a2' });
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(selection.selectedHashes()).toEqual(['a2']);
      });
      expect(lines(list)).toEqual(['Alpha', 'a4', 'a2', 'Beta', 'a3', 'a1']);
    });
  });

  describe('with a mouse', () => {
    const three = () =>
      load([
        makeTorrent('a1', { name: 'alpha' }),
        makeTorrent('a2', { name: 'beta' }),
        makeTorrent('a3', { name: 'gamma' }),
      ]);

    it('click selects a single card and does not open details', () => {
      three();
      const emit = vi.spyOn(commandBus, 'emit');
      const list = create().componentInstance;

      list.onClick(get('a1'), click());
      list.onClick(get('a2'), click());

      expect(selection.selectedHashes()).toEqual(['a2']);
      expect(list.selectionMode()).toBe(false);
      expect(emit).not.toHaveBeenCalled();
    });

    it('ctrl click toggles', () => {
      three();
      const list = create().componentInstance;

      list.onClick(get('a1'), click());
      list.onClick(get('a2'), click({ ctrlKey: true }));
      expect(selection.selectedHashes().sort()).toEqual(['a1', 'a2']);
      list.onClick(get('a1'), click({ metaKey: true }));
      expect(selection.selectedHashes()).toEqual(['a2']);
    });

    it('shift click selects the visible range', () => {
      three();
      load([
        makeTorrent('a1', { name: 'keep 1' }),
        makeTorrent('a2', { name: 'hidden' }),
        makeTorrent('a3', { name: 'keep 3' }),
        makeTorrent('a4', { name: 'keep 4' }),
      ]);
      filter.setSearch('keep');
      const list = create().componentInstance;

      // Newest first: a4, a3, a1.
      list.onClick(get('a4'), click());
      list.onClick(get('a1'), click({ shiftKey: true }));

      expect(selection.selectedHashes()).toEqual(['a4', 'a3', 'a1']);
    });

    it.each([
      ['DETAILS', { type: 'UI_OPEN_TORRENT_DETAILS', hash: 'a1' }],
      ['SAVE_PATH', { type: 'UI_OPEN_DESTINATION', remotePath: '/dl/a', hash: 'a1' }],
      ['INLINE_EDIT', { type: 'UI_RENAME_TORRENT' }],
    ] as const)('double click with %s emits its command', async (action, command) => {
      load([makeTorrent('a1', { content_path: '/dl/a' })]);
      setSettings({ rowDoubleClickAction: action });
      const emit = vi.spyOn(commandBus, 'emit');
      const list = create().componentInstance;

      await list.onDoubleClick(get('a1'));

      expect(emit).toHaveBeenCalledWith(expect.objectContaining(command));
    });

    it('double click with NONE does nothing', async () => {
      load([makeTorrent('a1')]);
      setSettings({ rowDoubleClickAction: 'NONE' });
      const emit = vi.spyOn(commandBus, 'emit');

      await create().componentInstance.onDoubleClick(get('a1'));

      expect(emit).not.toHaveBeenCalled();
    });

    it('right click selects the card and opens the context menu at the pointer', async () => {
      three();
      const list = create().componentInstance;
      const event = new MouseEvent('contextmenu', {
        clientX: 12,
        clientY: 34,
        cancelable: true,
      });

      await list.onContextMenu(get('a2'), event);

      expect(event.defaultPrevented).toBe(true);
      expect(selection.selectedHashes()).toEqual(['a2']);
      expect(buildTorrentMenu).toHaveBeenCalledWith(
        expect.objectContaining({ rowPinned: null, selected: [get('a2')] }),
      );
      expect(menu.openAt).toHaveBeenCalledWith(12, 34, { items: expect.any(Array) });
    });

    it('right click inside the selection keeps the whole selection', async () => {
      three();
      const list = create().componentInstance;
      selection.set([get('a1'), get('a2')]);

      await list.onContextMenu(get('a2'), new MouseEvent('contextmenu'));

      expect(selection.selectedHashes()).toEqual(['a1', 'a2']);
    });

    it('the hover button opens the context menu without selecting through the card', async () => {
      three();
      const list = create().componentInstance;
      const event = click({ clientX: 5, clientY: 6 });
      const stop = vi.spyOn(event, 'stopPropagation');

      await list.onMenuButton(get('a3'), event);

      expect(stop).toHaveBeenCalled();
      expect(selection.selectedHashes()).toEqual(['a3']);
      expect(menu.openAt).toHaveBeenCalledWith(5, 6, expect.anything());
    });
  });

  it('clears the selection when the cards go away', () => {
    load([makeTorrent('a1')]);
    const fixture = create();
    selection.set([get('a1')]);

    fixture.destroy();

    expect(selection.selectedHashes()).toEqual([]);
  });

  describe('with touch', () => {
    beforeEach(() => isTouch.set(true));

    it('tap opens details', () => {
      load([makeTorrent('a1')]);
      const emit = vi.spyOn(commandBus, 'emit');
      const list = create().componentInstance;

      list.onClick(get('a1'), click());

      expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'a1' });
    });

    it('long press enters selection mode with that card', () => {
      load([makeTorrent('a1'), makeTorrent('a2')]);
      const list = create().componentInstance;
      expect(list.selectionMode()).toBe(false);

      list.onLongPress(get('a2'));

      expect(selection.selectedHashes()).toEqual(['a2']);
      expect(list.selectionMode()).toBe(true);
    });

    it('tap toggles in selection mode and leaving it clears', () => {
      load([makeTorrent('a1'), makeTorrent('a2')]);
      const emit = vi.spyOn(commandBus, 'emit');
      const list = create().componentInstance;

      list.onLongPress(get('a1'));
      list.onClick(get('a2'), click());
      expect(selection.selectedHashes().sort()).toEqual(['a1', 'a2']);
      list.clearSelection();
      expect(list.selectionMode()).toBe(false);
      expect(emit).not.toHaveBeenCalled();
    });

    it('selectAll selects every visible torrent', () => {
      load([makeTorrent('a1'), makeTorrent('a2')]);
      const list = create().componentInstance;

      list.selectAll();

      expect(selection.selectedHashes().sort()).toEqual(['a1', 'a2']);
    });

    it('ignores the native context menu and double click', async () => {
      load([makeTorrent('a1')]);
      const emit = vi.spyOn(commandBus, 'emit');
      const list = create().componentInstance;

      await list.onContextMenu(get('a1'), new MouseEvent('contextmenu'));
      await list.onDoubleClick(get('a1'));

      expect(menu.openAt).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    });

    it('removed torrents leave the selection', () => {
      load([makeTorrent('a1'), makeTorrent('a2')]);
      const list = create().componentInstance;
      list.onLongPress(get('a1'));
      list.onClick(get('a2'), click());

      store.applyMaindata({ torrents_removed: ['a1'] } as never);
      TestBed.tick();
      expect(selection.selectedHashes()).toEqual(['a2']);

      store.applyMaindata({ torrents_removed: ['a2'] } as never);
      TestBed.tick();
      expect(list.selectionMode()).toBe(false);
    });
  });

  describe('a filter hiding selected torrents', () => {
    it('drops them from the selection, so bulk actions only hit visible ones', () => {
      load([makeTorrent('a1', { name: 'ubuntu' }), makeTorrent('a2', { name: 'debian' })]);
      create();
      selection.set([get('a1'), get('a2')]);
      TestBed.tick();

      filter.setSearch('ubuntu');
      TestBed.tick();

      expect(selection.selectedHashes()).toEqual(['a1']);
      expect(filter.external().search).toBe('ubuntu');
    });
  });

  describe('UI_SCROLL_TO_TORRENT (an added torrent already exists)', () => {
    it('selects the torrent when the list shows it', () => {
      load([makeTorrent('a1'), makeTorrent('a2')]);
      create();

      commandBus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'a2' });
      TestBed.tick();

      expect(selection.selectedHashes()).toEqual(['a2']);
    });

    it('leaves the selection and the filters alone when a filter hides it', () => {
      load([makeTorrent('a1', { name: 'ubuntu' }), makeTorrent('a2', { name: 'debian' })]);
      filter.setSearch('ubuntu');
      create();
      selection.set(get('a1'));
      TestBed.tick();

      commandBus.emit({ type: 'UI_SCROLL_TO_TORRENT', hash: 'a2' });
      TestBed.tick();

      expect(selection.selectedHashes()).toEqual(['a1']);
      expect(filter.external().search).toBe('ubuntu');
    });
  });

  // Compact rows are a grid option; the cards have no compact form.
  it('keeps the card height with compact rows on', () => {
    setSettings({ compactRows: true });
    const fixture = create();
    TestBed.tick();

    expect(fixture.componentInstance.itemSize).toBe(CARD_ITEM_SIZE);
    expect(fixture.nativeElement.querySelector('.bb-row')).toBeNull();
  });

  it('shows a loading message until the store is primed', () => {
    const fixture = create();
    expect(fixture.nativeElement.querySelector('[data-testid="list-loading"]')).not.toBeNull();
  });

  it('shows the empty message when the library has no torrents', () => {
    load([]);
    const fixture = create();
    expect(fixture.nativeElement.querySelector('[data-testid="list-empty"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="list-no-matches"]')).toBeNull();
  });

  it('shows the no-matches message when a search hides every torrent', () => {
    load([makeTorrent('a1', { name: 'ubuntu' })]);
    filter.setSearch('zzz');
    const fixture = create();
    expect(fixture.nativeElement.querySelector('[data-testid="list-no-matches"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="list-empty"]')).toBeNull();
  });

  describe('etaLabel', () => {
    it('shows an infinity symbol for the unknown ETA value 8640000', () => {
      expect(etaLabel(makeTorrent('a1', { eta: 8640000 }))).toBe('∞');
    });

    it('returns an empty string when the torrent is not downloading with a known ETA', () => {
      expect(etaLabel(makeTorrent('a1', { eta: 0 }))).toBe('');
    });

    it('formats a known ETA in seconds', () => {
      expect(etaLabel(makeTorrent('a1', { eta: 90 }))).not.toBe('');
      expect(etaLabel(makeTorrent('a1', { eta: 90 }))).not.toBe('∞');
    });
  });

  describe('keyboard navigation with a mouse', () => {
    // jsdom has no scrolling.
    beforeEach(() => {
      Element.prototype.scrollTo = vi.fn();
    });

    const five = () => {
      load(['k1', 'k2', 'k3', 'k4', 'k5'].map((hash) => makeTorrent(hash)));
      return create().componentInstance;
    };
    const press = (code: string, init: KeyboardEventInit = {}, target: EventTarget = window) => {
      const event = new KeyboardEvent('keydown', {
        code,
        key: code,
        cancelable: true,
        bubbles: true,
        ...init,
      });
      target.dispatchEvent(event);
      return event;
    };
    const order = (list: TorrentCardList) => list.items().map((t) => t.hash);

    it('moves the selection down and up from the clicked card', () => {
      const list = five();
      const [first, second, third] = order(list);
      list.onClick(get(first), click());

      const down = press('ArrowDown');
      press('ArrowDown');
      expect(down.defaultPrevented).toBe(true);
      expect(selection.selectedHashes()).toEqual([third]);

      press('ArrowUp');
      expect(selection.selectedHashes()).toEqual([second]);
    });

    it('starts from the first card, or the last when moving up, when nothing is selected', () => {
      const list = five();
      press('ArrowDown');
      expect(selection.selectedHashes()).toEqual([order(list)[0]]);

      selection.clear();
      press('ArrowUp');
      expect(selection.selectedHashes()).toEqual([order(list)[4]]);
    });

    it('Shift extends the range from the anchor and shrinks it back', () => {
      const list = five();
      const [, second, third, fourth] = order(list);
      list.onClick(get(second), click());

      press('ArrowDown', { shiftKey: true });
      press('ArrowDown', { shiftKey: true });
      expect(selection.selectedHashes().sort()).toEqual([second, third, fourth].sort());

      press('ArrowUp', { shiftKey: true });
      expect(selection.selectedHashes().sort()).toEqual([second, third].sort());
    });

    it('continues a Shift+click range from the anchor', () => {
      const list = five();
      const [first, second, third, fourth] = order(list);
      list.onClick(get(first), click());
      list.onClick(get(third), click({ shiftKey: true }));

      press('ArrowDown', { shiftKey: true });
      expect(selection.selectedHashes().sort()).toEqual([first, second, third, fourth].sort());
    });

    it('Home and End jump to the first and the last card', () => {
      const list = five();
      list.onClick(get(order(list)[2]), click());

      press('End');
      expect(selection.selectedHashes()).toEqual([order(list)[4]]);
      press('Home');
      expect(selection.selectedHashes()).toEqual([order(list)[0]]);
    });

    it('PageDown moves at least one card', () => {
      const list = five();
      list.onClick(get(order(list)[0]), click());

      press('PageDown');
      expect(selection.selectedHashes()).not.toEqual([order(list)[0]]);
    });

    it('Ctrl+A selects every visible card', () => {
      const list = five();
      const event = press('KeyA', { ctrlKey: true, key: 'a' });

      expect(event.defaultPrevented).toBe(true);
      expect(selection.selectedHashes().sort()).toEqual(order(list).sort());
    });

    it('leaves Ctrl+arrows to the queue hotkeys', () => {
      const list = five();
      list.onClick(get(order(list)[0]), click());

      press('ArrowDown', { ctrlKey: true });
      expect(selection.selectedHashes()).toEqual([order(list)[0]]);
    });

    it('does nothing while typing, with Alt, or on touch devices', () => {
      const list = five();
      list.onClick(get(order(list)[0]), click());
      const input = document.createElement('input');
      document.body.appendChild(input);

      const typed = press('ArrowDown', {}, input);
      press('ArrowDown', { altKey: true });
      isTouch.set(true);
      press('ArrowDown');

      expect(typed.defaultPrevented).toBe(false);
      expect(selection.selectedHashes()).toEqual([order(list)[0]]);
      input.remove();
    });
  });

  it('handles the list hotkeys, as the grid does', () => {
    load([makeTorrent('h1')]);
    create();
    selection.set([get('h1')]);
    const emit = vi.spyOn(commandBus, 'emit');

    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Delete' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F4' }));

    expect(emit).toHaveBeenCalledWith({
      type: 'UI_TORRENT_DELETE_REQUEST',
      defaultRemoveFiles: false,
    });
    expect(emit).toHaveBeenCalledWith({ type: 'TORRENT_PAUSE' });
  });
});
