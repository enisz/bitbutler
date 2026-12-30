import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DEFAULT_SIDEBAR_SETTINGS, SidebarSettings } from '../../../models/sidebar-settings.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { FilterService, GRID_FILTER_INITIAL } from '../../../services/filter.service';
import { SidebarSettingsService } from '../../../services/sidebar-settings.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';
import { Status } from './status';

const flushMicrotasks = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('Status', () => {
  let component: Status;
  let fixture: ComponentFixture<Status>;

  let filterMock: {
    external: ReturnType<typeof signal<typeof GRID_FILTER_INITIAL.external>>;
    columns: ReturnType<typeof signal<typeof GRID_FILTER_INITIAL.columns>>;
    clearStates: ReturnType<typeof vi.fn>;
    setStates: ReturnType<typeof vi.fn>;
    clearTrackers: ReturnType<typeof vi.fn>;
    setTrackers: ReturnType<typeof vi.fn>;
    clearSavePaths: ReturnType<typeof vi.fn>;
    setSavePaths: ReturnType<typeof vi.fn>;
    clearCategories: ReturnType<typeof vi.fn>;
    setCategories: ReturnType<typeof vi.fn>;
    clearTags: ReturnType<typeof vi.fn>;
    setTags: ReturnType<typeof vi.fn>;
    setAdded: ReturnType<typeof vi.fn>;
    resetAll: ReturnType<typeof vi.fn>;
  };
  let torrentStoreMock: {
    totalCount: ReturnType<typeof signal<number>>;
    countsByState: ReturnType<typeof signal<Record<string, number>>>;
    torrentsArray: ReturnType<typeof signal<any[]>>;
    categoriesWithCounts: ReturnType<
      typeof signal<{ key: string; label: string; count: number }[]>
    >;
    tagsWithCounts: ReturnType<typeof signal<{ key: string; label: string; count: number }[]>>;
  };
  let commandBusMock: { emit: ReturnType<typeof vi.fn> };
  let sidebarSettingsMock: {
    load: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    asObservable: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    sidebarSettingsMock = {
      load: vi.fn().mockResolvedValue(DEFAULT_SIDEBAR_SETTINGS),
      save: vi.fn().mockResolvedValue(undefined),
      asObservable: vi.fn().mockReturnValue(of(DEFAULT_SIDEBAR_SETTINGS)),
    };
    filterMock = {
      external: signal({ ...GRID_FILTER_INITIAL.external }),
      columns: signal({}),
      clearStates: vi.fn(),
      setStates: vi.fn(),
      clearTrackers: vi.fn(),
      setTrackers: vi.fn(),
      clearSavePaths: vi.fn(),
      setSavePaths: vi.fn(),
      clearCategories: vi.fn(),
      setCategories: vi.fn(),
      clearTags: vi.fn(),
      setTags: vi.fn(),
      setAdded: vi.fn(),
      resetAll: vi.fn(),
    };
    torrentStoreMock = {
      totalCount: signal(0),
      countsByState: signal({}),
      torrentsArray: signal([]),
      categoriesWithCounts: signal([]),
      tagsWithCounts: signal([]),
    };
    commandBusMock = { emit: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [Status],
      providers: [
        { provide: FilterService, useValue: filterMock },
        { provide: TorrentStoreService, useValue: torrentStoreMock },
        { provide: CommandBusService, useValue: commandBusMock },
        { provide: SidebarSettingsService, useValue: sidebarSettingsMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(Status);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await flushMicrotasks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // "Clear all filters" empties the search too, so a search alone is reason enough to offer it.
  it('offers clearing all filters when only a search is active', () => {
    expect(component.hasAnyFilter()).toBe(false);

    filterMock.external.set({ ...GRID_FILTER_INITIAL.external, search: 'linux' });

    expect(component.hasAnyFilter()).toBe(true);
  });

  it('offers clearing all filters when only a column filter is active', () => {
    expect(component.hasAnyFilter()).toBe(false);

    filterMock.columns.set({ name: { filterType: 'text', filter: 'x' } });

    expect(component.hasAnyFilter()).toBe(true);
  });

  describe('setGroup', () => {
    it('should call filterService.clearStates when key is "all"', () => {
      component.setGroup('all');
      expect(filterMock.clearStates).toHaveBeenCalled();
    });

    it('should add the downloading group states when not yet active', () => {
      component.setGroup('downloading');
      expect(filterMock.setStates).toHaveBeenCalledWith(
        new Set(['downloading', 'forcedDL', 'queuedDL', 'metaDL', 'stalledDL']),
      );
    });

    it('should preserve a previously selected group when adding a second one', () => {
      component.setGroup('stopped');
      component.setGroup('downloading');
      expect(filterMock.setStates).toHaveBeenLastCalledWith(
        new Set([
          'pausedDL',
          'pausedUP',
          'stoppedDL',
          'stoppedUP',
          'downloading',
          'forcedDL',
          'queuedDL',
          'metaDL',
          'stalledDL',
        ]),
      );
    });

    it('should remove the stopped group states when already fully active', () => {
      component.setGroup('stopped');
      component.setGroup('stopped');
      expect(filterMock.setStates).toHaveBeenLastCalledWith(new Set());
    });

    it('should not add or remove anything for an unknown key', () => {
      component.setGroup('downloading');
      filterMock.setStates.mockClear();
      component.setGroup('nonexistent');
      expect(filterMock.setStates).not.toHaveBeenCalled();
    });

    it('should preserve an overlapping sibling group when toggling one off', () => {
      // Select Downloading, then Active, then deselect Downloading again. Downloading and
      // Active overlap (both include the "downloading", "forcedDL" and "metaDL" states), which
      // is exactly the scenario that broke the old differential-set implementation.
      component.setGroup('downloading');
      component.setGroup('active');
      component.setGroup('downloading');

      expect(filterMock.setStates).toHaveBeenLastCalledWith(
        new Set([
          'downloading',
          'uploading',
          'forcedDL',
          'forcedUP',
          'metaDL',
          'moving',
          'allocating',
        ]),
      );
    });
  });

  describe('setTrackerGroup', () => {
    it('should call clearTrackers when key is "all"', () => {
      component.setTrackerGroup('all');
      expect(filterMock.clearTrackers).toHaveBeenCalled();
    });

    it('should add the key to the current set when not yet selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        trackers: new Set(['tracker.a.com']),
      });
      component.setTrackerGroup('tracker.b.com');
      expect(filterMock.setTrackers).toHaveBeenCalledWith(
        new Set(['tracker.a.com', 'tracker.b.com']),
      );
    });

    it('should remove the key from the current set when already selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        trackers: new Set(['tracker.a.com', 'tracker.b.com']),
      });
      component.setTrackerGroup('tracker.a.com');
      expect(filterMock.setTrackers).toHaveBeenCalledWith(new Set(['tracker.b.com']));
    });
  });

  describe('setSavePathGroup', () => {
    it('should call clearSavePaths when key is "all"', () => {
      component.setSavePathGroup('all');
      expect(filterMock.clearSavePaths).toHaveBeenCalled();
    });

    it('should add the key to the current set when not yet selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        savePaths: new Set(['/downloads']),
      });
      component.setSavePathGroup('/media');
      expect(filterMock.setSavePaths).toHaveBeenCalledWith(new Set(['/downloads', '/media']));
    });

    it('should remove the key from the current set when already selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        savePaths: new Set(['/downloads', '/media']),
      });
      component.setSavePathGroup('/downloads');
      expect(filterMock.setSavePaths).toHaveBeenCalledWith(new Set(['/media']));
    });
  });

  describe('setCategoryGroup', () => {
    it('should call clearCategories when key is "all"', () => {
      component.setCategoryGroup('all');
      expect(filterMock.clearCategories).toHaveBeenCalled();
    });

    it('should add the key to the current set when not yet selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        categories: new Set(['Movies']),
      });
      component.setCategoryGroup('TV');
      expect(filterMock.setCategories).toHaveBeenCalledWith(new Set(['Movies', 'TV']));
    });

    it('should remove the key from the current set when already selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        categories: new Set(['Movies', 'TV']),
      });
      component.setCategoryGroup('Movies');
      expect(filterMock.setCategories).toHaveBeenCalledWith(new Set(['TV']));
    });
  });

  describe('setTagGroup', () => {
    it('should call clearTags when key is "all"', () => {
      component.setTagGroup('all');
      expect(filterMock.clearTags).toHaveBeenCalled();
    });

    it('should add the key to the current set when not yet selected', () => {
      filterMock.external.set({ ...GRID_FILTER_INITIAL.external, tags: new Set(['hd']) });
      component.setTagGroup('4k');
      expect(filterMock.setTags).toHaveBeenCalledWith(new Set(['hd', '4k']));
    });

    it('should remove the key from the current set when already selected', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        tags: new Set(['hd', '4k']),
      });
      component.setTagGroup('hd');
      expect(filterMock.setTags).toHaveBeenCalledWith(new Set(['4k']));
    });
  });

  describe('clearAll', () => {
    it('should call filterService.resetAll', () => {
      component.clearAll();
      expect(filterMock.resetAll).toHaveBeenCalled();
    });

    it('should persist the cleared active filters', () => {
      sidebarSettingsMock.save.mockClear();
      component.clearAll();
      expect(sidebarSettingsMock.save).toHaveBeenCalledWith(
        expect.objectContaining({
          activeFilters: {
            statusKeys: [],
            trackers: [],
            savePaths: [],
            categories: [],
            tags: [],
            added: null,
          },
        }),
      );
    });
  });

  describe('persisting active filters', () => {
    it('should persist the selected status keys after setGroup', () => {
      sidebarSettingsMock.save.mockClear();
      component.setGroup('downloading');
      expect(sidebarSettingsMock.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeFilters: expect.objectContaining({ statusKeys: ['downloading'] }),
        }),
      );
    });

    it('should persist the selected trackers after setTrackerGroup', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        trackers: new Set(['tracker.a.com']),
      });
      sidebarSettingsMock.save.mockClear();
      component.setTrackerGroup('tracker.a.com');
      expect(sidebarSettingsMock.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeFilters: expect.objectContaining({ trackers: ['tracker.a.com'] }),
        }),
      );
    });

    it('should persist the selected save paths after setSavePathGroup', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        savePaths: new Set(['/downloads']),
      });
      sidebarSettingsMock.save.mockClear();
      component.setSavePathGroup('/downloads');
      expect(sidebarSettingsMock.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeFilters: expect.objectContaining({ savePaths: ['/downloads'] }),
        }),
      );
    });

    it('should persist the selected categories after setCategoryGroup', () => {
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        categories: new Set(['Movies']),
      });
      sidebarSettingsMock.save.mockClear();
      component.setCategoryGroup('Movies');
      expect(sidebarSettingsMock.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeFilters: expect.objectContaining({ categories: ['Movies'] }),
        }),
      );
    });

    it('should persist the selected tags after setTagGroup', () => {
      filterMock.external.set({ ...GRID_FILTER_INITIAL.external, tags: new Set(['hd']) });
      sidebarSettingsMock.save.mockClear();
      component.setTagGroup('hd');
      expect(sidebarSettingsMock.save).toHaveBeenLastCalledWith(
        expect.objectContaining({
          activeFilters: expect.objectContaining({ tags: ['hd'] }),
        }),
      );
    });

    it('should not wipe out the persisted filterGroupsOpen state when only toggling group open state', () => {
      sidebarSettingsMock.save.mockClear();
      component.setGroupOpen('trackers', false);
      expect(sidebarSettingsMock.save).toHaveBeenCalledWith(
        expect.objectContaining({
          activeFilters: DEFAULT_SIDEBAR_SETTINGS.activeFilters,
        }),
      );
    });
  });

  describe('restoring active filters', () => {
    it('should reapply persisted filters once the sidebar settings load', async () => {
      const restored: SidebarSettings = {
        ...DEFAULT_SIDEBAR_SETTINGS,
        activeFilters: {
          statusKeys: ['downloading', 'stopped'],
          trackers: ['tracker.a.com'],
          savePaths: ['/downloads'],
          categories: ['Movies'],
          tags: ['hd'],
        },
      };
      sidebarSettingsMock.load.mockResolvedValue(restored);

      const restoredFixture = TestBed.createComponent(Status);
      restoredFixture.detectChanges();
      await flushMicrotasks();

      expect(filterMock.setStates).toHaveBeenCalledWith(
        new Set([
          'downloading',
          'forcedDL',
          'queuedDL',
          'metaDL',
          'stalledDL',
          'pausedDL',
          'pausedUP',
          'stoppedDL',
          'stoppedUP',
        ]),
      );
      expect(filterMock.setTrackers).toHaveBeenCalledWith(['tracker.a.com']);
      expect(filterMock.setSavePaths).toHaveBeenCalledWith(['/downloads']);
      expect(filterMock.setCategories).toHaveBeenCalledWith(['Movies']);
      expect(filterMock.setTags).toHaveBeenCalledWith(['hd']);
      expect(restoredFixture.componentInstance.activeStatusKeys()).toEqual(
        new Set(['downloading', 'stopped']),
      );
    });

    it('should ignore unknown persisted status keys', async () => {
      const restored: SidebarSettings = {
        ...DEFAULT_SIDEBAR_SETTINGS,
        activeFilters: {
          ...DEFAULT_SIDEBAR_SETTINGS.activeFilters,
          statusKeys: ['downloading', 'no-longer-a-group'],
        },
      };
      sidebarSettingsMock.load.mockResolvedValue(restored);

      const restoredFixture = TestBed.createComponent(Status);
      restoredFixture.detectChanges();
      await flushMicrotasks();

      expect(restoredFixture.componentInstance.activeStatusKeys()).toEqual(
        new Set(['downloading']),
      );
    });
  });

  describe('activeStatusKeys', () => {
    it('should return an empty set when no group has been selected', () => {
      expect(component.activeStatusKeys()).toEqual(new Set());
    });

    it('should include "stopped" after selecting the stopped group', () => {
      component.setGroup('stopped');
      expect(component.activeStatusKeys()).toEqual(new Set(['stopped']));
    });

    it('should include both keys after selecting two distinct groups', () => {
      component.setGroup('downloading');
      component.setGroup('stopped');
      expect(component.activeStatusKeys()).toEqual(new Set(['downloading', 'stopped']));
    });

    it('should ignore state changes not made through setGroup', () => {
      // The grid's raw states filter can coincidentally cover a group's states without the user
      // ever selecting that group (e.g. via a saved filter or external mutation). Highlighting
      // must reflect explicit selections only, not be re-derived from the raw states set.
      filterMock.external.set({
        ...GRID_FILTER_INITIAL.external,
        states: new Set(['downloading', 'forcedDL', 'queuedDL', 'metaDL', 'stalledDL']),
      });
      expect(component.activeStatusKeys()).toEqual(new Set());
    });

    it('should not include "downloading" when active and inactive are both selected', () => {
      // Active and Inactive overlap: their union fully covers Downloading's 5 states too, but
      // "downloading" was never explicitly selected and must not be highlighted as active.
      component.setGroup('active');
      component.setGroup('inactive');
      expect(component.activeStatusKeys()).toEqual(new Set(['active', 'inactive']));
    });
  });

  describe('categoriesAction', () => {
    it('should emit UI_MANAGE_CATEGORIES when invoked', () => {
      component.categoriesAction().action();
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_MANAGE_CATEGORIES' });
    });
  });

  describe('tagsAction', () => {
    it('should emit UI_MANAGE_TAGS when invoked', () => {
      component.tagsAction().action();
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_MANAGE_TAGS' });
    });
  });

  describe('statusItems variant', () => {
    it('should not assign a variant to any status item', () => {
      for (const item of component.statusItems()) {
        expect(item.variant).toBeUndefined();
      }
    });
  });

  describe('the menu of a tag or category', () => {
    const event = { clientX: 12, clientY: 34 } as MouseEvent;
    const ids = (entries: ContextMenuEntry[]) =>
      entries.map((e) => (e.kind === 'item' ? e.id : e.kind));

    it('opens at the pointer with a mouse', () => {
      const openAt = vi
        .spyOn(TestBed.inject(ContextMenuService), 'openAt')
        .mockReturnValue(undefined as never);

      component['openMenu']('tag', { key: '4K', event });

      expect(openAt).toHaveBeenCalledWith(12, 34, expect.anything());
      expect(ids(openAt.mock.calls[0][2].items)).toEqual(['colors']);
      expect(component['sheetOpen']()).toBe(false);
    });

    it('opens the sheet with the name on touch', () => {
      const openAt = vi.spyOn(TestBed.inject(ContextMenuService), 'openAt');
      Object.defineProperty(component, 'isTouch', { value: () => true });

      component['openMenu']('category', { key: 'Films', event });

      expect(openAt).not.toHaveBeenCalled();
      expect(component['sheetOpen']()).toBe(true);
      expect(component['menuLabel']()).toEqual({ kind: 'category', name: 'Films' });
      expect(ids(component['sheetEntries']())).toEqual(['colors']);
    });
  });
});
