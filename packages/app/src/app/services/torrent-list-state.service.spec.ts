import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import {
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  TorrentListGridSettings,
} from '../models/torrent-list-grid.model';
import { Torrent } from '../models/torrent.model';
import { FilterService } from './filter.service';
import { PlatformService } from './platform.service';
import { SelectionStoreService } from './selection-store.service';
import { TorrentListGridSettingsService } from './torrent-list-grid.settings.service';
import { TorrentListStateService } from './torrent-list-state.service';

const torrent = (hash: string, extra: Partial<Torrent> = {}): Torrent =>
  ({ hash, name: hash, ...extra }) as Torrent;

describe('TorrentListStateService', () => {
  const isPhone = signal(false);
  const isTouch = signal(false);
  const selected = signal<Torrent[]>([]);
  const filtered = signal<Torrent[]>([]);
  let stored: TorrentListGridSettings;
  let settings$: BehaviorSubject<TorrentListGridSettings>;

  const columnState = () => [
    { colId: 'name', sort: null },
    { colId: 'size', sort: 'asc' as const },
    { colId: 'tracker', sort: null },
  ];

  beforeEach(() => {
    isPhone.set(false);
    isTouch.set(false);
    selected.set([]);
    filtered.set([]);
    stored = { ...DEFAULT_TORRENT_LIST_GRID_SETTINGS, columnState: columnState() };
    settings$ = new BehaviorSubject(stored);
    TestBed.configureTestingModule({
      providers: [
        { provide: PlatformService, useValue: { isPhone, isTouch } },
        { provide: SelectionStoreService, useValue: { selected } },
        { provide: FilterService, useValue: { filtered } },
        {
          provide: TorrentListGridSettingsService,
          useValue: {
            asObservable: () => settings$.asObservable(),
            update: async (
              mutate: (s: TorrentListGridSettings) => TorrentListGridSettings | null,
            ) => {
              const next = mutate(stored);
              if (!next) return;
              stored = next;
              settings$.next(next);
            },
          },
        },
      ],
    });
  });

  const service = () => TestBed.inject(TorrentListStateService);
  const hashes = () =>
    service()
      .items()
      .map((t) => t.hash);

  it('defaults to grid view and added_on desc', () => {
    expect(service().view()).toBe('grid');
    expect(service().sort()).toEqual({ key: 'added_on', desc: true });
    filtered.set([torrent('a', { added_on: 1 }), torrent('b', { added_on: 2 })]);
    expect(hashes()).toEqual(['b', 'a']);
  });

  it('tells the sort on the screen and applies one that only the grid has', async () => {
    expect(service().shownSort()).toEqual({ key: 'size', desc: false });
    await service().applySort({ key: 'tracker', desc: true });
    expect(service().shownSort()).toEqual({ key: 'tracker', desc: true });
    expect(service().sort()).toEqual({ key: 'added_on', desc: true });
    isPhone.set(true);
    expect(service().shownSort()).toEqual({ key: 'added_on', desc: true });
  });

  it('phone forces cards', () => {
    isPhone.set(true);
    expect(service().view()).toBe('cards');
  });

  it.each(['grid', 'cards'] as const)(
    'a touch selection in the %s view starts selection mode, a mouse one does not',
    async (view) => {
      await service().setView(view);
      selected.set([torrent('a')]);
      expect(service().selectionMode()).toBe(false);
      isTouch.set(true);
      expect(service().selectionMode()).toBe(true);
      selected.set([]);
      expect(service().selectionMode()).toBe(false);
    },
  );

  it('follows the view setting elsewhere', async () => {
    await service().setView('cards');
    expect(service().view()).toBe('cards');
  });

  it('sorts by name ascending with hash tie-break', async () => {
    filtered.set([
      torrent('3', { name: 'beta' }),
      torrent('2', { name: 'Alpha' }),
      torrent('1', { name: 'alpha' }),
    ]);
    await service().setSort('name');
    expect(service().sort()).toEqual({ key: 'name', desc: false });
    expect(hashes()).toEqual(['1', '2', '3']);
  });

  it('numeric keys sort with missing values as 0', async () => {
    filtered.set([torrent('a'), torrent('b', { ratio: 2 }), torrent('c', { ratio: -1 })]);
    await service().setSort('ratio');
    expect(hashes()).toEqual(['b', 'a', 'c']);
  });

  it('setSort on the same key flips direction', async () => {
    await service().setSort('size');
    expect(service().sort()).toEqual({ key: 'size', desc: true });
    await service().setSort('size');
    expect(service().sort()).toEqual({ key: 'size', desc: false });
  });

  it('setSort also sorts the stored grid column state', async () => {
    await service().setSort('name');
    expect(stored.columnState).toEqual([
      { colId: 'name', sort: 'asc', sortIndex: 0 },
      { colId: 'size', sort: null, sortIndex: null },
      { colId: 'tracker', sort: null, sortIndex: null },
    ]);
  });

  it('syncFromGrid ignores non card columns and a cleared sort', async () => {
    service().syncFromGrid('tracker', 'asc');
    service().syncFromGrid('name', null);
    await Promise.resolve();
    expect(service().sort()).toEqual({ key: 'added_on', desc: true });
  });

  it('syncFromGrid adopts a card column', async () => {
    service().syncFromGrid('size', 'asc');
    await Promise.resolve();
    expect(service().sort()).toEqual({ key: 'size', desc: false });
  });

  // The bound only catches an accidental O(n^2) sort, not normal CI jitter.
  it('sorts 12000 torrents without a quadratic slowdown', () => {
    filtered.set(
      Array.from({ length: 12000 }, (_, i) =>
        torrent(String(i).padStart(40, '0'), { added_on: (i * 7919) % 12000 }),
      ),
    );
    const list = service();
    const start = performance.now();
    expect(list.items()).toHaveLength(12000);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('syncFromGrid stores the grid state it saw, so the older one is not re-applied', async () => {
    const live = [{ colId: 'size', sort: 'desc' as const, width: 321 }];
    service().syncFromGrid('size', 'desc', live);
    await Promise.resolve();
    expect(stored.columnState).toEqual(live);
  });
});
