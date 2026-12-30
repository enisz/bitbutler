import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SavedFilterContent, SavedFilters } from '../models/saved-filter.model';
import { SavedSort } from '../models/saved-filter.model';
import type { ListGroup } from '../models/torrent-list-grid.model';
import { FilterService } from './filter.service';
import { SavedFiltersService } from './saved-filters.service';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';
import { SidebarFiltersService } from './sidebar-filters.service';
import { SidebarSettingsService } from './sidebar-settings.service';
import { TorrentListStateService } from './torrent-list-state.service';
import { TorrentNotesService } from './torrent-notes.service';
import { TorrentStoreService } from './torrent-store.service';

const ROW = 'SavedFiltersService.s1';

describe('SavedFiltersService', () => {
  let service: SavedFiltersService;
  let sidebar: SidebarFiltersService;
  let filters: FilterService;
  let rows: Record<string, unknown>;
  const currentServerId = signal<string | null>('s1');
  const shownSort = signal<SavedSort>({ key: 'added_on', desc: true });
  const view = signal<'grid' | 'cards'>('grid');
  const group = signal<ListGroup | null>(null);
  const setGroup = vi.fn(async (by: ListGroup | null) => group.set(by));
  const applySortAndGroup = vi.fn(async (sort: SavedSort, by: ListGroup | null) => {
    shownSort.set(sort);
    group.set(by);
  });

  const stored = () => (rows[ROW] as SavedFilters).filters;
  const saveCurrent = (name: string) => service.save(name, service.current());
  const names = () => service.filters().map((f) => f.name);

  beforeEach(async () => {
    rows = {};
    currentServerId.set('s1');
    shownSort.set({ key: 'added_on', desc: true });
    view.set('grid');
    group.set(null);
    setGroup.mockClear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SettingsService,
          useValue: {
            get: async (id: string) => structuredClone(rows[id] ?? null),
            set: async (id: string, value: unknown) => void (rows[id] = structuredClone(value)),
          },
        },
        { provide: ServerStoreService, useValue: { currentServerId } },
        {
          provide: SidebarSettingsService,
          useValue: { asObservable: () => of(undefined), save: vi.fn() },
        },
        { provide: TorrentNotesService, useValue: { notes: signal(new Map()) } },
        {
          provide: TorrentListStateService,
          useValue: { shownSort, view, group, setGroup, applySortAndGroup },
        },
      ],
    });
    TestBed.inject(TorrentStoreService).applyMaindata({
      full_update: true,
      torrents: {
        a: { hash: 'a', name: 'Alpha', category: 'Films', tags: '4K, family', state: 'error' },
        b: { hash: 'b', name: 'Beta', category: 'Films', tags: '', state: 'uploading' },
        c: { hash: 'c', name: 'Gamma', category: '', tags: '4K', state: 'uploading' },
      },
    } as never);
    service = TestBed.inject(SavedFiltersService);
    sidebar = TestBed.inject(SidebarFiltersService);
    filters = TestBed.inject(FilterService);
    TestBed.tick();
    await service.remove([]);
  });

  it('has nothing to save while all torrents are shown', () => {
    expect(service.canSave()).toBe(false);
    expect(service.allActive()).toBe(true);
    sidebar.toggleCategory('Films');
    expect(service.canSave()).toBe(true);
    expect(service.allActive()).toBe(false);
  });

  it('saves a grouping alone too, and tells it from the ungrouped one', async () => {
    group.set('category');
    expect(service.canSave()).toBe(true);
    expect(service.allActive()).toBe(false);
    await saveCurrent('Grouped');
    expect(service.activeId()).toBe(service.filters()[0].id);
    group.set('tag');
    expect(service.activeId()).toBeNull();
  });

  it('brings back everything it saved', async () => {
    sidebar.toggleStatus('errored');
    sidebar.toggleCategory('Films');
    sidebar.toggleTag('4K');
    sidebar.setAdded('30d');
    filters.setSearch('alp');
    shownSort.set({ key: 'eta', desc: false });
    group.set('tag');
    const content = service.current();
    await saveCurrent(' Failed films ');
    expect(stored()).toEqual([
      { id: expect.any(String), name: 'Failed films', updatedAt: expect.any(Number), content },
    ]);

    service.applyAll();
    expect(group()).toBeNull();
    shownSort.set({ key: 'name', desc: false });
    filters.setColumnModel({ size: {} });
    expect(service.activeId()).toBeNull();

    service.apply(service.filters()[0].id);
    expect(service.current()).toEqual(content);
    expect(applySortAndGroup).toHaveBeenCalledWith({ key: 'eta', desc: false }, 'tag');
    expect(filters.columns()).toEqual({});
    expect(service.activeId()).toBe(service.filters()[0].id);
  });

  it('is active only while the list shows exactly that', async () => {
    sidebar.toggleCategory('Films');
    sidebar.toggleCategory('Music');
    await saveCurrent('Films');
    const { id } = service.filters()[0];
    // The order of the categories does not matter.
    service.applyAll();
    sidebar.toggleCategory('Music');
    sidebar.toggleCategory('Films');
    expect(service.activeId()).toBe(id);

    shownSort.set({ key: 'name', desc: false });
    expect(service.activeId()).toBeNull();
    shownSort.set({ key: 'added_on', desc: true });
    filters.setColumnModel({ size: {} });
    expect(service.activeId()).toBeNull();
    filters.setColumnModel({});
    sidebar.toggleCategory('Music');
    expect(service.activeId()).toBeNull();
  });

  it('has nothing to save while a saved filter is the same', async () => {
    sidebar.toggleCategory('Films');
    await saveCurrent('Films');
    expect(service.canSave()).toBe(false);
    expect(service.allActive()).toBe(false);
    // The filters of the columns are not saved, so they make no difference.
    filters.setColumnModel({ size: {} });
    expect(service.canSave()).toBe(false);
    filters.setColumnModel({});
    shownSort.set({ key: 'name', desc: false });
    expect(service.canSave()).toBe(true);
    shownSort.set({ key: 'added_on', desc: true });
    group.set('tag');
    expect(service.canSave()).toBe(true);
    group.set(null);
    expect(service.canSave()).toBe(false);
    await service.remove([service.filters()[0].id]);
    expect(service.canSave()).toBe(true);
  });

  it('does not mind on the cards that they cannot sort by a column of the grid', async () => {
    sidebar.toggleCategory('Films');
    shownSort.set({ key: 'eta', desc: false });
    await saveCurrent('Films');
    view.set('cards');
    shownSort.set({ key: 'name', desc: false });
    expect(service.activeId()).toBe(service.filters()[0].id);
  });

  it('counts what each would show', async () => {
    sidebar.toggleCategory('Films');
    await saveCurrent('Films');
    sidebar.toggleTag('4K');
    await saveCurrent('4K films');
    service.applyAll();
    sidebar.toggleCategory('No such category');
    await saveCurrent('Gone');
    expect([...service.counts().values()]).toEqual([2, 1, 0]);
  });

  it('renames, updates, moves and removes', async () => {
    sidebar.toggleCategory('Films');
    for (const name of ['one', 'two', 'three']) await saveCurrent(name);
    const [one, two, three] = service.filters().map((f) => f.id);

    await service.move(three, 0);
    expect(names()).toEqual(['three', 'one', 'two']);
    await service.move(three, 2);
    expect(names()).toEqual(['one', 'two', 'three']);

    await service.rename(two, ' second ');
    sidebar.toggleTag('4K');
    await service.update(one);
    expect(names()).toEqual(['one', 'second', 'three']);
    expect(service.filters().map((f) => f.content.tags)).toEqual([['4K'], [], []]);

    await service.remove([one, three]);
    expect(names()).toEqual(['second']);
    expect(stored()).toHaveLength(1);
  });

  it('knows the names in use, whatever their case', async () => {
    sidebar.toggleCategory('Films');
    await saveCurrent('Films');
    expect(service.nameTaken(' films ')).toBe(true);
    expect(service.nameTaken('films', service.filters()[0].id)).toBe(false);
    expect(service.nameTaken('Music')).toBe(false);
  });

  it('has its own filters for each server', async () => {
    sidebar.toggleCategory('Films');
    await saveCurrent('Films');
    currentServerId.set('s2');
    TestBed.tick();
    expect(service.filters()).toEqual([]);
  });

  it('reads a row with missing and unknown parts', async () => {
    rows['SavedFiltersService.s2'] = {
      filters: [
        null,
        { id: 'x' },
        { id: 'y', name: 'Old', content: { statusKeys: ['errored', 'nope'], group: 'x' } },
      ],
    };
    currentServerId.set('s2');
    TestBed.tick();
    await service.remove([]);
    expect(names()).toEqual(['Old']);
    const content: SavedFilterContent = service.filters()[0].content;
    expect(content.statusKeys).toEqual(['errored']);
    expect(content.categories).toEqual([]);
    expect(content.group).toBeNull();
    expect(content.sort).toEqual({ key: 'added_on', desc: true });
  });
});
