import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SavedFilter } from '../../../models/saved-filter.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { FilterService } from '../../../services/filter.service';
import { PlatformService } from '../../../services/platform.service';
import { SavedFilterActionsService } from '../../../services/saved-filter-actions.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';
import { SavedFilterBar } from './saved-filter-bar';

describe('SavedFilterBar', () => {
  let fixture: ComponentFixture<SavedFilterBar>;
  const films = { id: 'a', name: 'Films' } as SavedFilter;
  const isPhone = signal(false);
  const isTouch = signal(false);
  const external = signal<{ added?: string | null }>({});
  const saved = {
    filters: signal<SavedFilter[]>([]),
    activeId: signal<string | null>(null),
    allActive: signal(true),
    canSave: signal(false),
    counts: signal(new Map([['a', 7]])),
    apply: vi.fn(),
    applyAll: vi.fn(),
  };
  const actions = { saveCurrent: vi.fn(), update: vi.fn(), rename: vi.fn(), remove: vi.fn() };
  const setAdded = vi.fn();
  const group = signal<string | null>(null);
  const setGroup = vi.fn();
  const openAt = vi.fn();
  const emit = vi.fn();
  const all = (id: string) =>
    [...fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)] as HTMLButtonElement[];

  beforeEach(async () => {
    vi.clearAllMocks();
    isPhone.set(false);
    isTouch.set(false);
    external.set({});
    group.set(null);
    saved.filters.set([films]);
    saved.activeId.set(null);
    saved.allActive.set(true);
    saved.canSave.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: PlatformService, useValue: { isPhone, isTouch } },
        { provide: FilterService, useValue: { external } },
        { provide: SavedFiltersService, useValue: saved },
        { provide: SavedFilterActionsService, useValue: actions },
        { provide: SidebarFiltersService, useValue: { setAdded } },
        { provide: TorrentListStateService, useValue: { group, setGroup } },
        { provide: TorrentStoreService, useValue: { totalCount: signal(30) } },
        { provide: CommandBusService, useValue: { emit } },
        { provide: ContextMenuService, useValue: { openAt } },
      ],
    });
    fixture = TestBed.createComponent(SavedFilterBar);
    await fixture.whenStable();
  });

  it('shows all torrents and each saved filter with its count', () => {
    expect(all('filter-all')[0].textContent).toContain('30');
    expect(all('filter-chip').map((c) => c.textContent!.trim())).toEqual(['Films7']);
    all('filter-chip')[0].click();
    expect(saved.apply).toHaveBeenCalledWith('a');
    all('filter-all')[0].click();
    expect(saved.applyAll).toHaveBeenCalled();
  });

  it('marks the active one', async () => {
    expect(all('filter-all')[0].getAttribute('aria-pressed')).toBe('true');
    saved.allActive.set(false);
    saved.activeId.set('a');
    await fixture.whenStable();
    expect(all('filter-all')[0].getAttribute('aria-pressed')).toBe('false');
    expect(all('filter-chip')[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('can save only when something is filtered', async () => {
    expect(all('filter-save')[0].disabled).toBe(true);
    saved.canSave.set(true);
    await fixture.whenStable();
    all('filter-save')[0].click();
    expect(actions.saveCurrent).toHaveBeenCalled();
  });

  it('is there on a phone only with a saved filter or something to save', async () => {
    isPhone.set(true);
    await fixture.whenStable();
    expect(all('filter-all')).toHaveLength(1);
    // The date filter is in the sheet of the sort there.
    expect(all('added-filter')).toHaveLength(0);
    saved.filters.set([]);
    await fixture.whenStable();
    expect(all('filter-all')).toHaveLength(0);
    saved.canSave.set(true);
    await fixture.whenStable();
    expect(all('filter-save')).toHaveLength(1);
  });

  it.each([false, true])('opens the settings of the saved filters (phone: %s)', async (phone) => {
    isPhone.set(phone);
    await fixture.whenStable();
    expect(all('filter-manage')).toHaveLength(1);
    // On a phone it scrolls with the filters.
    expect(all('filter-manage')[0].closest('.bb-filter-chips') !== null).toBe(phone);
    all('filter-manage')[0].click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS', pane: 'saved-filters' });
    saved.filters.set([]);
    saved.canSave.set(true);
    await fixture.whenStable();
    expect(all('filter-manage')).toHaveLength(0);
  });

  it('sets the date filter', async () => {
    external.set({ added: '7d' });
    await fixture.whenStable();
    expect(all('added-filter')[0].textContent).toContain('pages.main.added.7d');
    const options = [...fixture.nativeElement.querySelectorAll('.dropdown-item')].slice(
      0,
      4,
    ) as HTMLButtonElement[];
    expect(options.map((o) => o.classList.contains('active'))).toEqual([false, false, true, false]);
    options[1].click();
    expect(setAdded).toHaveBeenLastCalledWith('today');
    options[0].click();
    expect(setAdded).toHaveBeenLastCalledWith(null);
  });

  it('sets the grouping', async () => {
    group.set('tracker');
    await fixture.whenStable();
    expect(all('list-group')[0].textContent).toContain('pages.main.group.tracker');
    const options = [...fixture.nativeElement.querySelectorAll('.dropdown-item')].slice(
      4,
    ) as HTMLButtonElement[];
    expect(options).toHaveLength(5);
    options[1].click();
    expect(setGroup).toHaveBeenLastCalledWith('category');
    options[0].click();
    expect(setGroup).toHaveBeenLastCalledWith(null);
  });

  const rightClick = () => {
    all('filter-chip')[0].dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    return (openAt.mock.lastCall?.[2].items ?? []) as Extract<ContextMenuEntry, { kind: 'item' }>[];
  };

  it('has a menu on right click', () => {
    saved.canSave.set(true);
    const items = rightClick();
    const run = (id: string) => (items.find((i) => i.id === id)!.action as () => void)();
    run('update');
    expect(actions.update).toHaveBeenCalledWith(films);
    run('rename');
    expect(actions.rename).toHaveBeenCalledWith(films);
    run('delete');
    expect(actions.remove).toHaveBeenCalledWith([films]);
    run('manage');
    expect(emit).toHaveBeenCalledWith({
      type: 'UI_OPEN_SETTINGS',
      pane: 'saved-filters',
    });
  });

  it('cannot update a filter when there is nothing to save', () => {
    const disabled = () => rightClick().find((i) => i.id === 'update')!.disabled;
    expect(disabled()).toBe(true);
    saved.canSave.set(true);
    expect(disabled()).toBe(false);
  });

  it('opens the menu as a sheet on a long press', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      isTouch.set(true);
      fixture.detectChanges();
      all('filter-chip')[0].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      vi.advanceTimersByTime(600);
      fixture.detectChanges();
    } finally {
      vi.useRealTimers();
    }
    expect(fixture.nativeElement.querySelector('.bb-sheet__title').textContent).toBe('Films');
    rightClick();
    expect(openAt).not.toHaveBeenCalled();
  });
});
