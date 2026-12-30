import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BackService } from '../../../services/back.service';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService, GRID_FILTER_INITIAL } from '../../../services/filter.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { PhoneTopBar } from './phone-top-bar';

describe('PhoneTopBar', () => {
  let fixture: ComponentFixture<PhoneTopBar>;
  const state = signal<{ free_space_on_disk?: number } | null>(null);
  const emit = vi.fn();
  const external = signal(GRID_FILTER_INITIAL.external);
  const setSearch = vi.fn((search: string) => external.update((e) => ({ ...e, search })));
  const setSort = vi.fn();
  const setAdded = vi.fn();
  const setGroup = vi.fn();

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    state.set(null);
    emit.mockReset();
    setSearch.mockClear();
    external.set(GRID_FILTER_INITIAL.external);
    setSort.mockReset();
    TestBed.configureTestingModule({
      imports: [PhoneTopBar],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        {
          provide: FilterService,
          useValue: { external, setSearch },
        },
        { provide: SidebarFiltersService, useValue: { setAdded } },
        { provide: ServerStateStoreService, useValue: { state } },
        {
          provide: ServerStoreService,
          useValue: { currentServer: signal({ name: 'Home' }) },
        },
        {
          provide: TorrentListStateService,
          useValue: {
            sort: signal({ key: 'added_on', desc: true }),
            setSort,
            group: signal(null),
            setGroup,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PhoneTopBar);
    fixture.detectChanges();
  });

  it('the sheet of the sort has the grouping too', () => {
    fixture.componentInstance['sortOpen'].set(true);
    fixture.detectChanges();
    expect(q('group-none').getAttribute('aria-current')).toBe('true');
    q('group-state').click();
    expect(setGroup).toHaveBeenCalledWith('state');
    expect(fixture.componentInstance['sortOpen']()).toBe(false);
  });

  it('the sheet of the sort has the date filter too', () => {
    fixture.componentInstance['sortOpen'].set(true);
    fixture.detectChanges();
    expect(q('added-any').getAttribute('aria-current')).toBe('true');
    q('added-7d').click();
    expect(setAdded).toHaveBeenCalledWith('7d');
    q('added-any').click();
    expect(setAdded).toHaveBeenLastCalledWith(null);
    expect(fixture.componentInstance['sortOpen']()).toBe(false);
  });

  // The free space is in the status bar at the bottom.
  it('shows the server name without the free space', () => {
    state.set({ free_space_on_disk: 1024 });
    fixture.detectChanges();

    expect(q('phone-server-name').textContent).toContain('Home');
    expect(q('phone-free-space')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('1 KiB');
  });

  it('the hamburger asks for the drawer', () => {
    const opened = vi.fn();
    fixture.componentInstance.menu.subscribe(opened);

    q('phone-menu').click();

    expect(opened).toHaveBeenCalled();
  });

  it('the gear opens the settings', () => {
    q('phone-settings').click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS' });
  });

  describe('search', () => {
    const input = () => q('phone-search') as HTMLInputElement | null;
    const open = () => {
      q('phone-search-open').click();
      fixture.detectChanges();
    };

    it('is hidden behind a magnifier button, with the server name shown', () => {
      expect(input()).toBeNull();
      expect(q('phone-search-open')).not.toBeNull();
      expect(q('phone-server-name')).not.toBeNull();
    });

    it('the magnifier shows the field in place of the server name, focused', async () => {
      open();
      await fixture.whenStable();
      expect(input()).not.toBeNull();
      expect(document.activeElement).toBe(input());
      expect(q('phone-server-name')).toBeNull();
      expect(q('phone-search-open')).toBeNull();
    });

    it('typing searches', () => {
      open();
      input()!.value = 'ubuntu';
      input()!.dispatchEvent(new Event('input'));
      expect(setSearch).toHaveBeenCalledWith('ubuntu');
    });

    it('leaving an empty field hides it again', () => {
      open();
      input()!.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      expect(input()).toBeNull();
      expect(q('phone-server-name')).not.toBeNull();
    });

    it('leaving a field with text keeps it, so the filtered list says why', () => {
      open();
      input()!.value = 'ubuntu';
      input()!.dispatchEvent(new Event('input'));
      input()!.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      expect(input()?.value).toBe('ubuntu');
    });

    it('the X clears the search and hides the field', () => {
      open();
      input()!.value = 'ubuntu';
      input()!.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      q('phone-search-clear').click();
      fixture.detectChanges();
      expect(setSearch).toHaveBeenLastCalledWith('');
      expect(input()).toBeNull();
    });

    it('the back button clears the search and hides the field', () => {
      external.update((e) => ({ ...e, search: 'linux' }));
      fixture.detectChanges();
      expect(TestBed.inject(BackService).back()).toBe(true);
      fixture.detectChanges();
      expect(setSearch).toHaveBeenCalledWith('');
      expect(q('phone-search')).toBeNull();
    });

    it('a search set elsewhere shows the field', () => {
      external.update((e) => ({ ...e, search: 'debian' }));
      fixture.detectChanges();
      expect(input()?.value).toBe('debian');
    });
  });

  it('the sort sheet marks the active key and changes the sort', () => {
    q('phone-sort').click();
    fixture.detectChanges();
    const active = q('sort-added_on') as HTMLElement;
    expect(active.getAttribute('aria-current')).toBe('true');

    q('sort-name').click();
    fixture.detectChanges();

    expect(setSort).toHaveBeenCalledWith('name');
    expect(q('sort-name')).toBeNull();
  });
});
