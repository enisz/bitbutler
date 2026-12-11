import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import {
  DEFAULT_MOBILE_LIST_SETTINGS,
  MobileListSettings,
} from '../../../../models/mobile-list-settings.model';
import { Torrent } from '../../../../models/torrent.model';
import { formatBytes, formatBytesPerSec } from '../../../../pipes/format-bytes';
import { CommandBusService } from '../../../../services/command-bus.service';
import { FilterService } from '../../../../services/filter.service';
import { MobileListSettingsService } from '../../../../services/mobile-list-settings.service';
import { PlatformService } from '../../../../services/platform.service';
import { SelectionStoreService } from '../../../../services/selection-store.service';
import { ServerStateStoreService } from '../../../../services/server-state-store.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';
import { PhoneMain } from './phone-main';

function makeTorrent(hash: string, state: string): Torrent {
  return {
    hash,
    name: hash,
    state,
    category: '',
    tags: '',
    tracker: '',
    save_path: '/',
    added_on: 1,
    progress: 0,
    dlspeed: 0,
    upspeed: 0,
    size: 1,
    ratio: 0,
    eta: 0,
  } as Torrent;
}

describe('PhoneMain', () => {
  let fixture: ComponentFixture<PhoneMain>;
  let component: PhoneMain;
  let filter: FilterService;
  let selection: SelectionStoreService;
  let store: TorrentStoreService;
  let commandBus: CommandBusService;
  let router: Router;
  let settings$: BehaviorSubject<MobileListSettings>;

  const q = <T extends Element = HTMLElement>(testId: string): T | null =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    settings$ = new BehaviorSubject(DEFAULT_MOBILE_LIST_SETTINGS);
    await TestBed.configureTestingModule({
      imports: [PhoneMain],
      providers: [
        {
          provide: MobileListSettingsService,
          useValue: {
            asObservable: () => settings$.asObservable(),
            load: () => Promise.resolve(settings$.value),
            save: (s: MobileListSettings) => {
              settings$.next(s);
              return Promise.resolve();
            },
          },
        },
        {
          provide: ServerStoreService,
          useValue: {
            currentServer: signal({ name: 'My server' }),
            servers: signal([
              { id: 'a', name: 'My server', protocol: 'http', host: 'one.lan', port: 8080 },
              { id: 'b', name: '', protocol: 'https', host: 'two.lan', port: 443 },
            ]),
            currentServerId: signal('a'),
          },
        },
      ],
    })
      .overrideComponent(PhoneMain, {
        set: { imports: [TranslatePipe], schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    filter = TestBed.inject(FilterService);
    selection = TestBed.inject(SelectionStoreService);
    store = TestBed.inject(TorrentStoreService);
    commandBus = TestBed.inject(CommandBusService);
    router = TestBed.inject(Router);

    store.applyMaindata({
      full_update: true,
      torrents: {
        a: makeTorrent('a', 'downloading'),
        b: makeTorrent('b', 'uploading'),
        c: makeTorrent('c', 'pausedDL'),
        d: makeTorrent('d', 'error'),
      },
    } as never);

    fixture = TestBed.createComponent(PhoneMain);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('applies typed search text to the shared filter', () => {
    const setSearch = vi.spyOn(filter, 'setSearch');
    const input = q<HTMLInputElement>('phone-search') as HTMLInputElement;
    input.value = 'ubuntu';
    input.dispatchEvent(new Event('input'));
    expect(setSearch).toHaveBeenCalledWith('ubuntu');
  });

  it('has no status chips under the search bar (states are filtered in the drawer)', () => {
    expect(fixture.nativeElement.querySelector('[data-testid^="chip-"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.bb-phone__chips')).toBeNull();
  });

  it('header has the menu, search and settings buttons only', () => {
    expect(q('phone-menu')).not.toBeNull();
    expect(q('phone-search')).not.toBeNull();
    expect(q('phone-settings')).not.toBeNull();
    expect(q('phone-sort')).toBeNull();
    expect(q('density-toggle')).toBeNull();
  });

  it('settings button navigates to /pages/mobile-settings on mobile', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    (TestBed.inject(PlatformService) as { settingsPath: string }).settingsPath =
      '/pages/mobile-settings';
    q('phone-settings')?.click();
    expect(navigate).toHaveBeenCalledWith(['/pages/mobile-settings']);
  });

  it('settings button navigates to /pages/settings on desktop platform', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    (TestBed.inject(PlatformService) as { settingsPath: string }).settingsPath = '/pages/settings';
    q('phone-settings')?.click();
    expect(navigate).toHaveBeenCalledWith(['/pages/settings']);
  });

  it('opens the drawer from the hamburger button and closes it again', () => {
    expect(q('phone-drawer')).toBeNull();
    q('phone-menu')?.click();
    fixture.detectChanges();
    expect(q('phone-drawer')).not.toBeNull();
    expect(q('phone-drawer')?.querySelector('app-status')).not.toBeNull();
    q('phone-drawer-backdrop')?.click();
    fixture.detectChanges();
    expect(q('phone-drawer')).toBeNull();
  });

  it('closes the drawer with the X button in the drawer header', () => {
    q('phone-menu')?.click();
    fixture.detectChanges();
    const close = q('phone-drawer-close');
    expect(close).not.toBeNull();
    expect(q('phone-drawer')?.querySelector('.bb-drawer__head')?.contains(close)).toBe(true);
    close?.click();
    fixture.detectChanges();
    expect(q('phone-drawer')).toBeNull();
  });

  it('shows the BitButler logo in the drawer header', () => {
    q('phone-menu')?.click();
    fixture.detectChanges();
    expect(q('phone-drawer')?.querySelector('app-bb-logo')).not.toBeNull();
  });

  describe('drawer server switcher', () => {
    const items = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('[data-testid="drawer-server"]'));
    beforeEach(() => {
      q('phone-menu')?.click();
      fixture.detectChanges();
    });

    it('lists every configured server above the status', () => {
      expect(items().length).toBe(2);
      const status = q('phone-drawer')?.querySelector('app-status') as Node;
      expect(items()[0].compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it('highlights the active server', () => {
      expect(items()[0].classList.contains('bb-drawer__server--active')).toBe(true);
      expect(items()[1].classList.contains('bb-drawer__server--active')).toBe(false);
    });

    it('shows the server url under its name, falling back to the url for an unnamed server', () => {
      expect(items()[0].textContent).toContain('My server');
      expect(items()[0].textContent).toContain('http://one.lan:8080');
      expect(items()[1].textContent).toContain('https://two.lan:443');
    });

    it('switches server and closes the drawer when another server is tapped', () => {
      const emit = vi.spyOn(commandBus, 'emit');
      items()[1].click();
      fixture.detectChanges();
      expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: 'b' });
      expect(component.drawerOpen()).toBe(false);
    });

    it('only closes the drawer when the active server is tapped', () => {
      const emit = vi.spyOn(commandBus, 'emit');
      items()[0].click();
      fixture.detectChanges();
      expect(emit).not.toHaveBeenCalled();
      expect(component.drawerOpen()).toBe(false);
    });
  });

  it('emits UI_ADD_TORRENT from the add button', () => {
    const emit = vi.spyOn(commandBus, 'emit');
    q('phone-add')?.click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });
  });

  it('shows the selection header with the count while torrents are selected', () => {
    expect(q('selection-header')).toBeNull();
    selection.setByHashes(['a', 'b']);
    fixture.detectChanges();
    expect(q('selection-header')).not.toBeNull();
    expect(component.selectedCount()).toBe(2);
    expect(q('phone-search')).toBeNull();
  });

  it('selects every listed torrent with select all', () => {
    selection.setByHashes(['a']);
    fixture.detectChanges();
    q('selection-select-all')?.click();
    expect(selection.selectedHashes().sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('clears the selection with the close button', () => {
    selection.setByHashes(['a']);
    fixture.detectChanges();
    q('selection-close')?.click();
    expect(selection.selected()).toEqual([]);
  });

  it('clears the selection when the phone shell is destroyed (e.g. the window grows back)', () => {
    selection.setByHashes(['a', 'b']);
    fixture.detectChanges();
    fixture.destroy();
    expect(selection.selected()).toEqual([]);
  });

  it('keeps filter state and selection across re-renders', () => {
    filter.setSearch('x');
    selection.setByHashes(['a']);
    fixture.detectChanges();
    const second = TestBed.createComponent(PhoneMain);
    second.detectChanges();
    expect(filter.external().search).toBe('x');
    expect(selection.selectedHashes()).toEqual(['a']);
  });

  describe('server context', () => {
    let serverState: ServerStateStoreService;
    beforeEach(() => {
      serverState = TestBed.inject(ServerStateStoreService);
    });

    it('shows the server name and free space in the header', () => {
      serverState.state.set({ free_space_on_disk: 189_000_000_000 } as never);
      fixture.detectChanges();
      expect(q('phone-server-name')?.textContent).toContain('My server');
      expect(component.freeSpace()).toBe(formatBytes(189_000_000_000));
      expect(q('phone-free-space')?.textContent).toContain('pages.main.phone.free-space');
    });

    it('hides the free space line until the server reports it', () => {
      serverState.state.set({ dl_info_speed: 1 } as never);
      fixture.detectChanges();
      expect(q('phone-free-space')).toBeNull();
      expect(component.freeSpace()).toBeNull();
    });

    it('shows global download and upload speed above the list', () => {
      serverState.state.set({
        dl_info_speed: 2048,
        up_info_speed: 1024,
        dl_info_data: 5000,
        up_info_data: 3000,
      } as never);
      fixture.detectChanges();
      const text = q('phone-speeds')?.textContent ?? '';
      expect(text).toContain(formatBytesPerSec(2048));
      expect(text).toContain(formatBytesPerSec(1024));
      const spans = q('phone-speeds')!.querySelectorAll('span');
      expect(spans[0].getAttribute('aria-label')).toBe('pages.main.phone.speed.download');
      expect(spans[1].getAttribute('aria-label')).toBe('pages.main.phone.speed.upload');
      expect(spans[0].classList).toContain('bb-phone__speed--dl');
      expect(spans[1].classList).toContain('bb-phone__speed--ul');
    });

    it('hides the speed line when there is no server state', () => {
      expect(q('phone-speeds')).toBeNull();
      expect(component.speeds()).toBeNull();
    });

    it('keeps the search usable', () => {
      const setSearch = vi.spyOn(filter, 'setSearch');
      const input = q<HTMLInputElement>('phone-search') as HTMLInputElement;
      input.value = 'abc';
      input.dispatchEvent(new Event('input'));
      expect(setSearch).toHaveBeenCalledWith('abc');
    });
  });
});
