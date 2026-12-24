import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService, GRID_FILTER_INITIAL } from '../../../services/filter.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { PhoneTopBar } from './phone-top-bar';

describe('PhoneTopBar', () => {
  let fixture: ComponentFixture<PhoneTopBar>;
  const state = signal<{ free_space_on_disk?: number } | null>(null);
  const emit = vi.fn();
  const setSearch = vi.fn();
  const setSort = vi.fn();

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    state.set(null);
    emit.mockReset();
    setSearch.mockReset();
    setSort.mockReset();
    TestBed.configureTestingModule({
      imports: [PhoneTopBar, TranslateModule.forRoot()],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        {
          provide: FilterService,
          useValue: { external: signal(GRID_FILTER_INITIAL.external), setSearch },
        },
        { provide: ServerStateStoreService, useValue: { state } },
        {
          provide: ServerStoreService,
          useValue: { currentServer: signal({ name: 'Home' }) },
        },
        {
          provide: TorrentListStateService,
          useValue: { sort: signal({ key: 'added_on', desc: true }), setSort },
        },
      ],
    });
    fixture = TestBed.createComponent(PhoneTopBar);
    fixture.detectChanges();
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

  it('typing searches', () => {
    const input = q('phone-search') as HTMLInputElement;
    input.value = 'ubuntu';
    input.dispatchEvent(new Event('input'));
    expect(setSearch).toHaveBeenCalledWith('ubuntu');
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
