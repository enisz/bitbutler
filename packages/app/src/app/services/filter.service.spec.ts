import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Torrent } from '../models/torrent.model';
import { FilterService, hasExternalFilter } from './filter.service';
import { MinuteClockService } from './minute-clock.service';
import { TorrentNotesService } from './torrent-notes.service';
import { TorrentStoreService } from './torrent-store.service';

describe('FilterService', () => {
  let service: FilterService;
  const now = new Date(2026, 0, 5, 10, 30).getTime();
  const clock = signal(now);
  const notes = signal<ReadonlyMap<string, { text: string }>>(new Map());

  beforeEach(() => {
    notes.set(new Map());
    TestBed.configureTestingModule({
      providers: [
        FilterService,
        { provide: TorrentNotesService, useValue: { notes } },
        { provide: MinuteClockService, useValue: { now: clock } },
      ],
    });
    service = TestBed.inject(FilterService);
  });

  it('should initialise with empty external filter', () => {
    expect(service.external().search).toBe('');
    expect(service.external().states.size).toBe(0);
  });

  it('should update search', () => {
    service.setSearch('test');
    expect(service.external().search).toBe('test');
  });

  it('finds a torrent by its note, also when the note comes later', () => {
    const torrent = (hash: string, name: string) => ({ hash, name }) as Torrent;
    TestBed.inject(TorrentStoreService).applyMaindata({
      full_update: true,
      torrents: { a: torrent('a', 'Ubuntu'), b: torrent('b', 'Debian') },
    } as never);
    const found = () => service.filtered().map((t) => t.hash);
    service.setSearch('Backup');
    expect(found()).toEqual([]);
    notes.set(new Map([['b', { text: 'My backup server' }]]));
    expect(found()).toEqual(['b']);
    expect(service.external().noteHashes).toEqual(new Set(['b']));
    service.setSearch('ubuntu');
    expect(found()).toEqual(['a']);
    service.clearSearch();
    expect(found()).toEqual(['a', 'b']);
  });

  describe('added', () => {
    const seconds = (time: number) => time / 1000;
    const DAY = 24 * 60 * 60;

    beforeEach(() => {
      clock.set(now);
      const midnight = seconds(new Date(2026, 0, 5).getTime());
      const times = {
        today: midnight,
        yesterday: midnight - 1,
        week: seconds(now) - 7 * DAY,
        older: seconds(now) - 7 * DAY - 1,
        month: seconds(now) - 30 * DAY,
        old: seconds(now) - 30 * DAY - 1,
      };
      TestBed.inject(TorrentStoreService).applyMaindata({
        full_update: true,
        torrents: Object.fromEntries(
          Object.entries(times).map(([hash, added_on]) => [hash, { hash, name: hash, added_on }]),
        ),
      } as never);
    });

    const shown = () => service.filtered().map((t) => t.hash);

    it.each([
      ['today' as const, ['today']],
      ['7d' as const, ['today', 'yesterday', 'week']],
      ['30d' as const, ['today', 'yesterday', 'week', 'older', 'month']],
      [null, ['today', 'yesterday', 'week', 'older', 'month', 'old']],
    ])('%s', (added, expected) => {
      service.setAdded(added);
      expect(shown()).toEqual(expected);
    });

    it('follows midnight', () => {
      service.setAdded('today');
      clock.set(new Date(2026, 0, 6).getTime());
      expect(shown()).toEqual([]);
    });

    it('is cleared with the others', () => {
      service.setAdded('today');
      expect(hasExternalFilter(service.external())).toBe(true);
      service.resetAll();
      expect(hasExternalFilter(service.external())).toBe(false);
    });
  });

  it('should update states', () => {
    service.setStates(['downloading', 'paused'] as any);
    expect(service.external().states.has('downloading' as any)).toBe(true);
  });

  it('should clear states', () => {
    service.setStates(['downloading'] as any);
    service.clearStates();
    expect(service.external().states.size).toBe(0);
  });

  it('should update column model', () => {
    service.setColumnModel({ name: { filterType: 'text' } });
    expect(service.columns()['name']).toBeDefined();
  });

  it('should reset all filters', () => {
    service.setSearch('test');
    service.setColumnModel({ name: { filterType: 'text' } });
    service.resetAll();
    expect(service.external().search).toBe('');
    expect(Object.keys(service.columns()).length).toBe(0);
  });

  it('should expose snapshot matching signal values', () => {
    service.setSearch('hello');
    expect(service.snapshot.external.search).toBe('hello');
  });

  it('should trim search input', () => {
    service.setSearch('  hello  ');
    expect(service.external().search).toBe('hello');
  });

  it('should clear search', () => {
    service.setSearch('hello');
    service.clearSearch();
    expect(service.external().search).toBe('');
  });

  it('should set and clear trackers', () => {
    service.setTrackers(['tracker1', 'tracker2']);
    expect(service.external().trackers.has('tracker1')).toBe(true);
    service.clearTrackers();
    expect(service.external().trackers.size).toBe(0);
  });

  it('should filter empty strings when setting trackers', () => {
    service.setTrackers(['tracker1', '  ', '']);
    expect(service.external().trackers.size).toBe(1);
  });

  it('should set and clear save paths', () => {
    service.setSavePaths(['/downloads', '/media']);
    expect(service.external().savePaths.has('/downloads')).toBe(true);
    service.clearSavePaths();
    expect(service.external().savePaths.size).toBe(0);
  });

  it('should set and clear categories', () => {
    service.setCategories(['movies', 'tv']);
    expect(service.external().categories.has('movies')).toBe(true);
    service.clearCategories();
    expect(service.external().categories.size).toBe(0);
  });

  it('should set and clear tags', () => {
    service.setTags(['hd', '4k']);
    expect(service.external().tags.has('hd')).toBe(true);
    service.clearTags();
    expect(service.external().tags.size).toBe(0);
  });

  it('should expose activeStates as a readonly set', () => {
    service.setStates(['downloading'] as any);
    expect(service.activeStates.has('downloading' as any)).toBe(true);
  });

  it('should set a single column filter', () => {
    service.setColumnFilter('name', { filterType: 'text', filter: 'ubuntu' });
    expect((service.columns() as any)['name']).toBeDefined();
  });

  it('should remove a column filter when value is null', () => {
    service.setColumnFilter('name', { filterType: 'text' });
    service.setColumnFilter('name', null);
    expect((service.columns() as any)['name']).toBeUndefined();
  });

  it('should ignore setColumnFilter with empty colId', () => {
    service.setColumnFilter('', { filterType: 'text' });
    expect(Object.keys(service.columns()).length).toBe(0);
  });

  it('should clear all column filters', () => {
    service.setColumnFilter('name', { filterType: 'text' });
    service.setColumnFilter('size', { filterType: 'number' });
    service.clearAllColumnFilters();
    expect(Object.keys(service.columns()).length).toBe(0);
  });

  it('should reset all filters including trackers, categories and tags', () => {
    service.setTrackers(['tracker1']);
    service.setCategories(['movies']);
    service.setTags(['hd']);
    service.resetAll();
    expect(service.external().trackers.size).toBe(0);
    expect(service.external().categories.size).toBe(0);
    expect(service.external().tags.size).toBe(0);
  });

  describe('filtered', () => {
    let filtered: FilterService;
    let torrentsArray: ReturnType<typeof signal<Torrent[]>>;

    const makeTorrent = (overrides: Partial<Torrent> & { hash: string }): Torrent =>
      ({
        name: overrides.hash,
        category: '',
        tags: '',
        save_path: '',
        state: 'downloading',
        tracker: '',
        ...overrides,
      }) as Torrent;

    beforeEach(() => {
      torrentsArray = signal<Torrent[]>([]);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [FilterService, { provide: TorrentStoreService, useValue: { torrentsArray } }],
      });
      filtered = TestBed.inject(FilterService);
    });

    it('should return all torrents unchanged when no filters are active', () => {
      const torrents = [makeTorrent({ hash: '1' }), makeTorrent({ hash: '2' })];
      torrentsArray.set(torrents);
      expect(filtered.filtered()).toEqual(torrents);
    });

    it('should OR within a group: torrents matching either of two selected categories', () => {
      const movie = makeTorrent({ hash: '1', category: 'Movies' });
      const tv = makeTorrent({ hash: '2', category: 'TV' });
      const music = makeTorrent({ hash: '3', category: 'Music' });
      torrentsArray.set([movie, tv, music]);

      filtered.setCategories(['Movies', 'TV']);

      expect(filtered.filtered()).toEqual([movie, tv]);
    });

    it('should AND across groups: only torrents matching both a category and a tag', () => {
      const movieHd = makeTorrent({ hash: '1', category: 'Movies', tags: 'hd' });
      const movie4k = makeTorrent({ hash: '2', category: 'Movies', tags: '4k' });
      const tvHd = makeTorrent({ hash: '3', category: 'TV', tags: 'hd' });
      torrentsArray.set([movieHd, movie4k, tvHd]);

      filtered.setCategories(['Movies']);
      filtered.setTags(['hd']);

      expect(filtered.filtered()).toEqual([movieHd]);
    });

    it('should OR within a group: torrents in any of several selected states', () => {
      const downloading = makeTorrent({ hash: '1', state: 'downloading' });
      const uploading = makeTorrent({ hash: '2', state: 'uploading' });
      const paused = makeTorrent({ hash: '3', state: 'pausedDL' });
      torrentsArray.set([downloading, uploading, paused]);

      filtered.setStates(['downloading', 'uploading']);

      expect(filtered.filtered()).toEqual([downloading, uploading]);
    });
  });

  describe('matches what the grid matches', () => {
    const torrent = (hash: string, patch: object) => ({
      hash,
      name: hash,
      state: 'downloading',
      category: '',
      tags: '',
      tracker: '',
      save_path: '/downloads',
      ...patch,
    });

    beforeEach(() => {
      TestBed.inject(TorrentStoreService).applyMaindata({
        full_update: true,
        torrents: {
          a: torrent('a', { tracker: 'https://tracker.example.org/announce' }),
          b: torrent('b', { save_path: '' }),
        },
      } as never);
    });

    const names = () => service.filtered().map((t) => t.name);

    it('filters by the normalised tracker host the sidebar offers', () => {
      service.setTrackers(['tracker.example.org']);
      expect(names()).toEqual(['a']);
      service.setTrackers(['(none)']);
      expect(names()).toEqual(['b']);
    });

    it('treats an empty save path as (none)', () => {
      service.setSavePaths(['(none)']);
      expect(names()).toEqual(['b']);
    });

    it('searches the name only, ignoring case', () => {
      service.setSearch('B');
      expect(names()).toEqual(['b']);
      service.setSearch('example.org');
      expect(names()).toEqual([]);
      service.setSearch('/downloads');
      expect(names()).toEqual([]);
    });

    describe('special filters', () => {
      const old = (days: number) => Math.floor(Date.now() / 1000 - days * 86400);
      const store = () => TestBed.inject(TorrentStoreService);
      const apply = (full_update: boolean, torrents: Record<string, Partial<Torrent>>) =>
        store().applyMaindata({ full_update, torrents } as never);

      beforeEach(() =>
        apply(true, {
          stuck: { name: 'stuck', state: 'stalledDL', added_on: old(3), last_activity: old(2) },
          idle: { name: 'idle', state: 'stalledUP', progress: 1, added_on: old(300) },
          fresh: { name: 'fresh', state: 'stalledDL', added_on: old(0.5) },
        }),
      );

      it('show only the stuck or only the idle torrents, together with the other filters', () => {
        service.setSpecial('stuck');
        expect(names()).toEqual(['stuck']);
        service.setSpecial('idle');
        expect(names()).toEqual(['idle']);
        service.setSearch('nothing');
        expect(names()).toEqual([]);
        service.resetAll();
        expect(names()).toEqual(['stuck', 'idle', 'fresh']);
      });

      it('follow the torrents, but only report a change when the matching ones change', () => {
        service.setSpecial('stuck');
        const before = service.external();
        apply(false, { idle: { upspeed: 1 } });
        expect(service.external()).toBe(before);
        apply(false, { stuck: { state: 'downloading' } });
        expect(service.external()).not.toBe(before);
        expect(names()).toEqual([]);
      });
    });
  });
});
