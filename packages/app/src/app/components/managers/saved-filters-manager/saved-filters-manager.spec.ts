import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { SavedFilter } from '../../../models/saved-filter.model';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { ContextMenuService } from '../../../services/context-menu.service';
import { PlatformService } from '../../../services/platform.service';
import { SavedFilterActionsService } from '../../../services/saved-filter-actions.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { ManagerList } from '../manager-list/manager-list';
import { SavedFiltersManager } from './saved-filters-manager';

const filter = (id: string, name: string): SavedFilter => ({
  id,
  name,
  updatedAt: 1,
  content: {
    search: '',
    statusKeys: [],
    trackers: [],
    savePaths: [],
    categories: [`cat-${id}`],
    tags: [],
    special: null,
    added: null,
    sort: { key: 'name', desc: false },
    group: null,
  },
});

describe('SavedFiltersManager', () => {
  let fixture: ComponentFixture<SavedFiltersManager>;
  const filters = signal<SavedFilter[]>([]);
  const actions = { rename: vi.fn(), move: vi.fn(), remove: vi.fn(), exportTorrents: vi.fn() };
  const [a, b, c] = [filter('a', 'One'), filter('b', 'Two'), filter('c', 'Three')];
  const text = () => fixture.nativeElement.textContent as string;

  beforeEach(async () => {
    vi.clearAllMocks();
    filters.set([a, b, c]);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SavedFiltersService,
          useValue: { filters, counts: signal(new Map([['a', 4]])) },
        },
        { provide: SavedFilterActionsService, useValue: actions },
        { provide: ContextMenuService, useValue: { openAt: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(SavedFiltersManager);
    await fixture.whenStable();
  });

  const entry = (row: number, id: string) =>
    fixture.componentInstance
      .menuEntries([fixture.componentInstance.rows()[row]])
      .find((e) => e.kind === 'item' && e.id === id) as Extract<ContextMenuEntry, { kind: 'item' }>;

  it('lists the filters in order with what they contain', () => {
    expect(fixture.componentInstance.rows().map((r) => [r.filter.name, r.count])).toEqual([
      ['One', 4],
      ['Two', 0],
      ['Three', 0],
    ]);
    expect(text()).toContain('cat-b');
    expect(fixture.nativeElement.querySelector('[data-testid="saved-filters-hint"]')).toBeNull();
  });

  it('tells how to make one when there is none', async () => {
    filters.set([]);
    await fixture.whenStable();
    expect(text()).toContain('components.saved-filter.empty');
  });

  it('moves by dragging and from the menu', () => {
    const list = fixture.debugElement.query(By.directive(ManagerList))
      .componentInstance as ManagerList<unknown>;
    list.reorder.emit({ item: fixture.componentInstance.rows()[2], to: 0 });
    expect(actions.move).toHaveBeenLastCalledWith(c, 0);
    (entry(1, 'up').action as () => void)();
    expect(actions.move).toHaveBeenLastCalledWith(b, 0);
    (entry(1, 'down').action as () => void)();
    expect(actions.move).toHaveBeenLastCalledWith(b, 2);
    expect(entry(0, 'up').disabled).toBe(true);
    expect(entry(2, 'down').disabled).toBe(true);
  });

  it('exports the torrents of one filter, where the platform can', () => {
    const can = vi.spyOn(TestBed.inject(PlatformService), 'can').mockReturnValue(true);
    (entry(1, 'export').action as () => void)();
    expect(actions.exportTorrents).toHaveBeenCalledWith(b);
    const ids = (rows = fixture.componentInstance.rows()) =>
      fixture.componentInstance.menuEntries(rows).map((e) => (e.kind === 'item' ? e.id : ''));
    expect(ids()).not.toContain('export');
    can.mockReturnValue(false);
    expect(entry(1, 'export')).toBeUndefined();
  });

  it('renames one and deletes the selected ones', () => {
    (entry(0, 'rename').action as () => void)();
    expect(actions.rename).toHaveBeenCalledWith(a);
    fixture.componentInstance.selected.set(fixture.componentInstance.rows().slice(1));
    fixture.componentInstance.deleteSelected();
    expect(actions.remove).toHaveBeenCalledWith([b, c]);
  });
});
