import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DEFAULT_SIDEBAR_SETTINGS } from '../models/sidebar-settings.model';
import { FilterService } from './filter.service';
import { SidebarFiltersService, SingleFilter } from './sidebar-filters.service';
import { SidebarSettingsService } from './sidebar-settings.service';

describe('SidebarFiltersService', () => {
  const save = vi.fn();
  const load = vi.fn();
  let service: SidebarFiltersService;
  let filters: FilterService;

  beforeEach(() => {
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SidebarSettingsService,
          useValue: { asObservable: () => of(DEFAULT_SIDEBAR_SETTINGS), save, load },
        },
      ],
    });
    service = TestBed.inject(SidebarFiltersService);
    filters = TestBed.inject(FilterService);
  });

  it.each<[SingleFilter, () => unknown, unknown]>([
    [{ status: 'errored' }, () => [...filters.external().states], ['error', 'missingFiles']],
    [{ category: 'Films' }, () => [...filters.external().categories], ['Films']],
    [{ tracker: 'a.org' }, () => [...filters.external().trackers], ['a.org']],
    [{ folder: '/d' }, () => [...filters.external().savePaths], ['/d']],
    [{ special: 'idle' }, () => filters.external().special, 'idle'],
  ])('showOnly %o replaces every other filter', (filter, read, expected) => {
    filters.setSearch('x');
    filters.setColumnModel({ name: {} });
    service.toggleTag('t');
    service.toggleStatus('stopped');

    service.showOnly(filter);

    expect(read()).toEqual(expected);
    const external = filters.external();
    const set = [external.states, external.categories, external.trackers, external.savePaths];
    expect(external.search).toBe('');
    expect(external.tags.size).toBe(0);
    expect(filters.columns()).toEqual({});
    expect(set.filter((s) => s.size > 0).length + (external.special ? 1 : 0)).toBe(1);
  });

  it('shows the status in the sidebar and saves it', () => {
    service.showOnly({ status: 'errored' });
    expect([...service.statusKeys()]).toEqual(['errored']);
    expect(save.mock.lastCall![0].activeFilters.statusKeys).toEqual(['errored']);
  });

  it('brings back the saved filters, without a status that it does not know', async () => {
    load.mockResolvedValue({
      ...DEFAULT_SIDEBAR_SETTINGS,
      activeFilters: {
        statusKeys: ['errored', 'no-longer-a-group'],
        trackers: ['a.org'],
        savePaths: ['/d'],
        categories: ['Films'],
        tags: ['hd'],
      },
    });
    await service.load();
    const external = filters.external();
    expect([...service.statusKeys()]).toEqual(['errored']);
    expect([...external.states]).toEqual(['error', 'missingFiles']);
    expect([...external.trackers]).toEqual(['a.org']);
    expect([...external.savePaths]).toEqual(['/d']);
    expect([...external.categories]).toEqual(['Films']);
    expect([...external.tags]).toEqual(['hd']);
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the date filter between runs, unless it is unknown', () => {
    service.setAdded('7d');
    const { activeFilters } = save.mock.lastCall![0];
    expect(activeFilters.added).toBe('7d');
    service.clearAll();
    service.restore(activeFilters);
    expect(filters.external().added).toBe('7d');
    service.restore({ ...activeFilters, added: 'last-year' as never });
    expect(filters.external().added).toBeNull();
  });

  it('clearing everything clears the special filter too', () => {
    service.showOnly({ special: 'stuck' });
    service.clearAll();
    expect(filters.external().special).toBeNull();
  });
});
