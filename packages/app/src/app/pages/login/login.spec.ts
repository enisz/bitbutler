import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfigurationService } from '../../services/configuration.service';
import { ElectronService } from '../../services/electron.service';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { LocalNetworkService } from '../../services/local-network.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ServerService } from '../../services/server.service';
import { ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { WindowService } from '../../services/window.service';
import { mockTranslateService } from '../../test-utils/translate.mock';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  let serverStoreMock: {
    servers: ReturnType<typeof signal<any[]>>;
    loading: ReturnType<typeof signal<boolean>>;
    currentServerId: ReturnType<typeof signal<string | null>>;
    currentServer: ReturnType<typeof signal<any>>;
    refresh: ReturnType<typeof vi.fn>;
    select: ReturnType<typeof vi.fn>;
    isAutoLoginSuppressed: ReturnType<typeof vi.fn>;
    clearAutoLoginSuppression: ReturnType<typeof vi.fn>;
  };
  let themeMock: {
    family: ReturnType<typeof signal<string>>;
    mode: ReturnType<typeof signal<string>>;
    effectiveMode: ReturnType<typeof signal<'light' | 'dark'>>;
    setFamily: ReturnType<typeof vi.fn>;
    setMode: ReturnType<typeof vi.fn>;
  };
  let translateMock: ReturnType<typeof mockTranslateService>;
  let generalSettingsMock: { load: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  let electronMock: {
    getBitButlerVersion: ReturnType<typeof vi.fn>;
    goToRelease: ReturnType<typeof vi.fn>;
  };
  let modalMock: { open: ReturnType<typeof vi.fn> };
  let pickAndImport: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    serverStoreMock = {
      servers: signal([]),
      loading: signal(false),
      currentServerId: signal(null),
      currentServer: signal(null),
      refresh: vi.fn().mockResolvedValue(undefined),
      select: vi.fn(),
      isAutoLoginSuppressed: vi.fn().mockReturnValue(false),
      clearAutoLoginSuppression: vi.fn(),
    };
    themeMock = {
      family: signal('bitbutler'),
      mode: signal('system'),
      effectiveMode: signal<'light' | 'dark'>('dark'),
      setFamily: vi.fn(),
      setMode: vi.fn(),
    };
    translateMock = mockTranslateService();
    translateMock.get.mockImplementation((key: string) => of(key));
    translateMock.translate.mockImplementation((key) =>
      signal(typeof key === 'function' ? key() : key),
    );
    generalSettingsMock = {
      load: vi.fn().mockResolvedValue({
        language: { language: 'us' },
        behavior: { startView: 'torrent-list' },
      }),
      save: vi.fn().mockResolvedValue(undefined),
    };
    electronMock = {
      getBitButlerVersion: vi.fn().mockReturnValue('1.0.0'),
      goToRelease: vi.fn(),
    };
    pickAndImport = vi.fn().mockResolvedValue(undefined);
    const rejectedResult = Promise.reject<void>(undefined);
    rejectedResult.catch(() => {});
    modalMock = {
      open: vi
        .fn()
        .mockReturnValue({ componentInstance: {}, close: vi.fn(), result: rejectedResult }),
    };

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        { provide: ServerStoreService, useValue: serverStoreMock },
        { provide: ServerService, useValue: { update: vi.fn().mockResolvedValue(undefined) } },
        { provide: ThemeService, useValue: themeMock },
        { provide: TranslateService, useValue: translateMock },
        { provide: GeneralSettingsService, useValue: generalSettingsMock },
        { provide: ToastService, useValue: { danger: vi.fn() } },
        { provide: ConfigurationService, useValue: { pickAndImport } },
        { provide: ElectronService, useValue: electronMock },
        { provide: CommandBusService, useValue: { emit: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: NgbModal, useValue: modalMock },
        {
          provide: QbService,
          useValue: { auth: { login: vi.fn().mockResolvedValue({ loggedIn: false }) } },
        },
        {
          provide: WindowService,
          useValue: {
            setOpenFilesEnabled: vi.fn().mockResolvedValue(undefined),
            maximize: vi.fn(),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // Or a torrent opened now would be compared with the list of the previous server.
  it('forgets the torrents of the server that was signed out', async () => {
    const store = TestBed.inject(TorrentStoreService);
    store.applyMaindata({ rid: 1, full_update: true, torrents: {} } as any);
    expect(store.isPrimed()).toBe(true);
    await component.ngOnInit();
    expect(store.isPrimed()).toBe(false);
  });

  describe('trackByFn', () => {
    it('should return item id when present', () => {
      expect(component.trackByFn(0, { id: 'abc' } as any)).toBe('abc');
    });

    it('should return the index when item id is absent', () => {
      expect(component.trackByFn(5, {} as any)).toBe(5);
    });

    it('should return the index when item is null', () => {
      expect(component.trackByFn(3, null as any)).toBe(3);
    });
  });

  describe('canConnect', () => {
    it('should return false when loading', () => {
      serverStoreMock.loading.set(true);
      serverStoreMock.servers.set([{ id: '1' }] as any);
      expect(component.canConnect()).toBe(false);
    });

    it('should return false when the server list is empty', () => {
      serverStoreMock.loading.set(false);
      serverStoreMock.servers.set([]);
      expect(component.canConnect()).toBe(false);
    });

    it('should return true when not loading and servers exist', () => {
      serverStoreMock.loading.set(false);
      serverStoreMock.servers.set([{ id: '1' }] as any);
      expect(component.canConnect()).toBe(true);
    });
  });

  describe('families', () => {
    it('should expose the shared THEME_FAMILIES list', () => {
      expect(component.families).toHaveLength(14);
      expect(component.families[0]).toEqual({ value: 'bitbutler', label: 'BitButler' });
    });
  });

  describe('languages', () => {
    it('should list the available languages', () => {
      expect(component.languages.map((l) => l.value)).toEqual(['us', 'hu']);
    });
  });

  describe('modes', () => {
    it('should list the available theme modes', () => {
      expect(component.modes().map((m) => m.value)).toEqual(['light', 'dark', 'system']);
    });
  });

  describe('currentFamily', () => {
    it('should reflect the active theme family', () => {
      themeMock.family.set('aurora');
      expect(component.currentFamily()).toBe('aurora');
    });
  });

  describe('currentMode', () => {
    it('should reflect the active theme mode', () => {
      themeMock.mode.set('dark');
      expect(component.currentMode()).toBe('dark');
    });
  });

  describe('currentLang', () => {
    it('should reflect the active language', () => {
      translateMock.getCurrentLang.mockReturnValue('hu');
      translateMock.onLangChange.next({ lang: 'hu', translations: {} });
      expect(component.currentLang()).toBe('hu');
    });
  });

  describe('setFamily', () => {
    it('should delegate to themeService.setFamily', () => {
      component.setFamily('aurora');
      expect(themeMock.setFamily).toHaveBeenCalledWith('aurora');
    });
  });

  describe('setMode', () => {
    it('should delegate to themeService.setMode', () => {
      component.setMode('dark');
      expect(themeMock.setMode).toHaveBeenCalledWith('dark');
    });
  });

  describe('setLanguage', () => {
    it('should do nothing when the language is already active', async () => {
      translateMock.getCurrentLang.mockReturnValue('us');
      await component.setLanguage('us');
      expect(generalSettingsMock.load).not.toHaveBeenCalled();
      expect(translateMock.use).not.toHaveBeenCalled();
    });

    it('should persist and switch the language when it changes', async () => {
      translateMock.getCurrentLang.mockReturnValue('us');
      await component.setLanguage('hu');
      expect(generalSettingsMock.save).toHaveBeenCalledWith(
        expect.objectContaining({ language: { language: 'hu' } }),
      );
      expect(translateMock.use).toHaveBeenCalledWith('hu');
    });
  });

  describe('quick settings toolbar', () => {
    it('should render four icon-only quick-setting buttons', () => {
      const buttons = fixture.debugElement.queryAll(By.css('.bb-quick-setting'));
      expect(buttons.length).toBe(4);
    });

    it('should label each quick-setting button for accessibility', () => {
      const buttons = fixture.debugElement.queryAll(By.css('.bb-quick-setting'));
      for (const button of buttons) {
        expect(button.attributes['aria-label']).toBeTruthy();
      }
    });
  });

  describe('empty state', () => {
    it('should hide the host form and show the add-server CTA when there are no servers', () => {
      serverStoreMock.servers.set([]);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.css('#server'))).toBeNull();
      expect(fixture.debugElement.query(By.css('.add-server-cta'))).not.toBeNull();
    });

    it('should show the host form and hide the add-server CTA when a server exists', () => {
      serverStoreMock.servers.set([{ id: '1', name: 'Local' }] as any);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.css('#server'))).not.toBeNull();
      expect(fixture.debugElement.query(By.css('.add-server-cta'))).toBeNull();
    });

    it('should call addNewServer when the add-server CTA is clicked', () => {
      serverStoreMock.servers.set([]);
      fixture.detectChanges();
      const addSpy = vi.spyOn(component, 'addNewServer').mockResolvedValue(undefined);

      fixture.debugElement.query(By.css('.add-server-cta')).nativeElement.click();

      expect(addSpy).toHaveBeenCalled();
    });

    it('should show the import hint and button below the add-server CTA when there are no servers', () => {
      serverStoreMock.servers.set([]);
      fixture.detectChanges();

      const add = fixture.debugElement.query(By.css('.add-server-cta')).nativeElement;
      const importButton = fixture.debugElement.query(
        By.css('.import-configuration-cta'),
      ).nativeElement;
      expect(fixture.nativeElement.textContent).toContain('pages.login.import-configuration-hint');
      expect(
        add.compareDocumentPosition(importButton) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('should hide the import button and hint when a server exists', () => {
      serverStoreMock.servers.set([{ id: '1', name: 'Local' }] as any);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.css('.import-configuration-cta'))).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain(
        'pages.login.import-configuration-hint',
      );
    });

    it('should start the import flow when the import button is clicked', () => {
      serverStoreMock.servers.set([]);
      fixture.detectChanges();

      fixture.debugElement.query(By.css('.import-configuration-cta')).nativeElement.click();

      expect(pickAndImport).toHaveBeenCalledTimes(1);
    });

    it('should show the get-started subtitle when there are no servers', () => {
      serverStoreMock.servers.set([]);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('pages.login.form-subtitle-empty');
    });

    it('should show the default subtitle when a server exists', () => {
      serverStoreMock.servers.set([{ id: '1', name: 'Local' }] as any);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).toContain('pages.login.form-subtitle');
      expect(fixture.nativeElement.textContent).not.toContain('pages.login.form-subtitle-empty');
    });
  });

  describe('goToRelease', () => {
    it('should delegate to electronService.goToRelease', () => {
      component.goToRelease();
      expect(electronMock.goToRelease).toHaveBeenCalled();
    });
  });

  describe('openManageServers', () => {
    it('should open the ManageServers modal', async () => {
      await component.openManageServers();
      expect(modalMock.open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ size: 'xl' }),
      );
    });

    it('should set hideConnect to true on the opened modal', async () => {
      const componentInstance: Record<string, unknown> = {};
      const mockRef = {
        componentInstance,
        result: new Promise(() => undefined),
        _contentRef: {
          componentRef: {
            setInput: vi.fn((name: string, value: unknown) => {
              componentInstance[name] = value;
            }),
          },
        },
      };
      modalMock.open.mockReturnValue(mockRef);
      await component.openManageServers();
      expect(componentInstance['hideConnect']).toBe(true);
    });
  });

  describe('hasServers', () => {
    it('should be false when there are no servers', () => {
      serverStoreMock.servers.set([]);
      expect(component.hasServers()).toBe(false);
    });

    it('should be true when at least one server exists', () => {
      serverStoreMock.servers.set([{ id: '1' }] as any);
      expect(component.hasServers()).toBe(true);
    });
  });

  describe('addNewServer', () => {
    it('should open the ServerEditor modal in add mode', async () => {
      await component.addNewServer();
      expect(modalMock.open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ size: 'lg' }),
      );
    });

    it('should emit SERVER_ADDED with the new id when the editor resolves', async () => {
      const commandBus = TestBed.inject(CommandBusService) as any;
      modalMock.open.mockReturnValue({ componentInstance: {}, result: Promise.resolve('new-id') });

      await component.addNewServer();

      expect(commandBus.emit).toHaveBeenCalledWith({ type: 'SERVER_ADDED', id: 'new-id' });
    });

    it('should not emit anything when the editor is dismissed', async () => {
      const commandBus = TestBed.inject(CommandBusService) as any;
      const dismissed = Promise.reject<string>(undefined);
      dismissed.catch(() => {});
      modalMock.open.mockReturnValue({ componentInstance: {}, result: dismissed });

      await component.addNewServer();

      expect(commandBus.emit).not.toHaveBeenCalled();
    });

    it('should ignore a second call while a modal is already open', async () => {
      let resolveResult!: (id: string) => void;
      const pending = new Promise<string>((resolve) => {
        resolveResult = resolve;
      });
      modalMock.open.mockReturnValue({ componentInstance: {}, result: pending });

      const first = component.addNewServer();
      const second = component.addNewServer();

      resolveResult('new-id');
      await Promise.all([first, second]);

      expect(modalMock.open).toHaveBeenCalledTimes(1);
    });
  });

  describe('connect', () => {
    let qbServiceMock: { login: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      qbServiceMock = (TestBed.inject(QbService) as any).auth;
    });

    function setCurrentServer(overrides: Record<string, unknown> = {}) {
      serverStoreMock.currentServer.set({
        id: 'srv-1',
        name: 'Local',
        host: 'localhost',
        protocol: 'http',
        port: 8080,
        username: 'admin',
        has_password: true,
        export_available: null,
        webapi_version: null,
        qb_version: null,
        ...overrides,
      });
    }

    it('refreshes the server store after a successful login and no longer writes connection info', async () => {
      setCurrentServer();
      serverStoreMock.refresh.mockClear();
      qbServiceMock.login.mockResolvedValue({ loggedIn: true });
      const getServerInfo = vi.spyOn(window.bitbutler.export, 'getServerInfo');
      const router = TestBed.inject(Router) as any;

      await component.connect();

      expect(serverStoreMock.refresh).toHaveBeenCalledTimes(1);
      expect(getServerInfo).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/pages/torrent-list']);
    });

    it.each([
      ['overview', '/pages/overview'],
      ['something-else', '/pages/torrent-list'],
    ])('opens the start view of the settings: %s', async (startView, path) => {
      setCurrentServer();
      qbServiceMock.login.mockResolvedValue({ loggedIn: true });
      generalSettingsMock.load.mockResolvedValue({ behavior: { startView } });
      await component.connect();
      expect((TestBed.inject(Router) as any).navigate).toHaveBeenCalledWith([path]);
    });

    it('does not fail the login when the settings cannot be read', async () => {
      setCurrentServer();
      qbServiceMock.login.mockResolvedValue({ loggedIn: true });
      generalSettingsMock.load.mockRejectedValue(new Error('no settings'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await component.connect();
      expect((TestBed.inject(Router) as any).navigate).toHaveBeenCalledWith([
        '/pages/torrent-list',
      ]);
    });

    it('does not fail the login when the refresh throws', async () => {
      setCurrentServer();
      qbServiceMock.login.mockResolvedValue({ loggedIn: true });
      serverStoreMock.refresh.mockRejectedValue(new Error('refresh failed'));
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const toastServiceMock = TestBed.inject(ToastService) as any;
      const router = TestBed.inject(Router) as any;

      await component.connect();

      expect(errorSpy).toHaveBeenCalled();
      expect(toastServiceMock.danger).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/pages/torrent-list']);
    });

    it('does not refresh when login did not succeed', async () => {
      setCurrentServer();
      serverStoreMock.refresh.mockClear();
      qbServiceMock.login.mockResolvedValue({ loggedIn: false });

      await component.connect();

      expect(serverStoreMock.refresh).not.toHaveBeenCalled();
    });

    it('logs the error and shows the connection-failed toast when login rejects', async () => {
      setCurrentServer({ export_available: null });
      qbServiceMock.login.mockRejectedValue(new Error('ECONNREFUSED'));
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const toastServiceMock = TestBed.inject(ToastService) as any;

      await component.connect();

      expect(errorSpy).toHaveBeenCalledWith(Login.name, 'connect', expect.any(Error));
      expect(toastServiceMock.danger).toHaveBeenCalledWith('ECONNREFUSED', '');
      expect(translateMock.instant).toHaveBeenCalledWith('pages.login.error.connection-failed');
    });

    it('explains the local network permission before it connects', async () => {
      setCurrentServer();
      qbServiceMock.login.mockResolvedValue({ loggedIn: true });
      const prepare = vi.spyOn(TestBed.inject(LocalNetworkService), 'prepare').mockResolvedValue();

      await component.connect();

      expect(prepare).toHaveBeenCalledOnce();
      expect(prepare.mock.invocationCallOrder[0]).toBeLessThan(
        qbServiceMock.login.mock.invocationCallOrder.at(-1)!,
      );
    });

    it('leaves the failure to the local network message when that is the reason', async () => {
      setCurrentServer();
      qbServiceMock.login.mockRejectedValue(new Error('timeout'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(TestBed.inject(LocalNetworkService), 'reportBlocked').mockResolvedValue(true);

      await component.connect();

      expect((TestBed.inject(ToastService) as any).danger).not.toHaveBeenCalled();
    });

    describe('missing credentials', () => {
      function credentialModalRef(result: Promise<unknown>) {
        const componentInstance: Record<string, unknown> = {};
        return {
          componentInstance,
          result,
          _contentRef: {
            componentRef: {
              setInput: vi.fn((name: string, value: unknown) => {
                componentInstance[name] = value;
              }),
            },
          },
        };
      }

      it('opens the credential prompt when username or password is missing', async () => {
        setCurrentServer({ username: '', has_password: false });
        const cancelled = Promise.reject(undefined);
        cancelled.catch(() => {});
        const modalRef = credentialModalRef(cancelled);
        modalMock.open.mockReturnValue(modalRef);

        await component.connect();

        expect(modalMock.open).toHaveBeenCalled();
        expect(modalRef.componentInstance['serverName']).toBe('Local');
        expect(qbServiceMock.login).not.toHaveBeenCalled();
      });

      it('persists credentials and logs in with no runtime args when the prompt saves', async () => {
        setCurrentServer({ username: '', has_password: false });
        qbServiceMock.login.mockResolvedValue({ loggedIn: true });
        modalMock.open.mockReturnValueOnce(
          credentialModalRef(
            Promise.resolve({ username: 'admin', password: 'secret', save: true }),
          ),
        );
        const serverServiceMock = TestBed.inject(ServerService) as any;

        await component.connect();

        expect(serverServiceMock.update).toHaveBeenCalledWith('srv-1', {
          username: 'admin',
          password: 'secret',
        });
        expect(qbServiceMock.login).toHaveBeenCalledWith('srv-1', undefined, undefined);
      });

      it('logs in with the entered credentials without persisting when the prompt does not save', async () => {
        setCurrentServer({ username: '', has_password: false });
        qbServiceMock.login.mockResolvedValue({ loggedIn: true });
        modalMock.open.mockReturnValueOnce(
          credentialModalRef(
            Promise.resolve({ username: 'admin', password: 'secret', save: false }),
          ),
        );
        const serverServiceMock = TestBed.inject(ServerService) as any;

        await component.connect();

        expect(serverServiceMock.update).not.toHaveBeenCalled();
        expect(qbServiceMock.login).toHaveBeenCalledWith('srv-1', 'admin', 'secret');
      });

      it('shows the connection-failed toast and does not proceed when persisting credentials fails', async () => {
        setCurrentServer({ username: '', has_password: false });
        modalMock.open.mockReturnValueOnce(
          credentialModalRef(
            Promise.resolve({ username: 'admin', password: 'secret', save: true }),
          ),
        );
        const serverServiceMock = TestBed.inject(ServerService) as any;
        serverServiceMock.update.mockRejectedValueOnce(new Error('IPC failure'));
        const toastServiceMock = TestBed.inject(ToastService) as any;

        await expect(component.connect()).resolves.toBeUndefined();

        expect(toastServiceMock.danger).toHaveBeenCalledWith('IPC failure', '');
        expect(translateMock.instant).toHaveBeenCalledWith('pages.login.error.connection-failed');
        expect(qbServiceMock.login).not.toHaveBeenCalled();
      });
    });
  });

  it('opens the settings from the gear button', () => {
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="login-open-settings"]')!
      .click();

    expect(TestBed.inject(CommandBusService).emit).toHaveBeenCalledWith({
      type: 'UI_OPEN_SETTINGS',
    });
  });
});
