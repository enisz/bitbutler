import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { BehaviorSubject, Subject } from 'rxjs';
import { CommandBusService } from './command-bus.service';
import { ConfirmService } from './confirm.service';
import { ElectronService } from './electron.service';
import { PathService } from './path.service';
import { PlatformService } from './platform.service';
import { QbPollingService } from './qb-polling.service';
import { QbService } from './qb.service';
import { SelectionStoreService } from './selection-store.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';
import { TorrentListGridSettingsService } from './torrent-list-grid.settings.service';
import { UiCommandHandlerService } from './ui-command-handler.service';

// The module cache is pre-warmed in beforeAll so dynamic import() calls in the service
// resolve as microtasks. Multiple setTimeout(0) round trips let all pending microtasks -
// including ones enqueued by callbacks that only run once an earlier round trip's macrotask
// fires - drain before asserting.
const flushPromises = async () => {
  for (let i = 0; i < 4; i++) {
    await new Promise<void>((resolve) => setTimeout(resolve));
  }
};

describe('UiCommandHandlerService', () => {
  let service: UiCommandHandlerService;
  let commands$: Subject<any>;
  let mockModalService: any;
  let commandBusEmit: ReturnType<typeof vi.fn>;
  let selectionStore: any;
  let setInputSpy: ReturnType<typeof vi.fn>;
  let mockPollingService: {
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
    isInitialLoading$: BehaviorSubject<boolean>;
  };
  let gridSettings$: BehaviorSubject<{ pausePollingOnModal: boolean }>;
  let confirmServiceConfirm: ReturnType<typeof vi.fn>;
  let routerNavigate: ReturnType<typeof vi.fn>;
  let qbAuthLogout: ReturnType<typeof vi.fn>;
  let serverStoreService: any;

  beforeAll(async () => {
    // Load all modal chunks into the Node.js ESM cache once before any test runs.
    // The service uses dynamic import() for each modal; without pre-warming, the first
    // import for each module requires async I/O which completes after flushPromises resolves.
    await Promise.all([
      import('../modals/delete-torrent/delete-torrent'),
      import('../modals/torrent-details/torrent-details'),
      import('../modals/add-torrent/add-torrent'),
      import('../components/about/about'),
      import('../modals/rename-torrent/rename-torrent'),
      import('../modals/set-path/set-path'),
      import('../modals/transfer-limit/transfer-limit'),
      import('../modals/share-limit/share-limit'),
      import('../modals/set-torrent-tags/set-torrent-tags'),
      import('../modals/set-torrent-category/set-torrent-category'),
      import('../modals/server-editor/server-editor'),
      import('../modals/update-available/update-available'),
      import('../modals/manage-tags/manage-tags'),
      import('../modals/manage-categories/manage-categories'),
      import('../modals/manage-servers/manage-servers'),
      import('../modals/export-torrents/export-torrents'),
      import('../modals/import-torrents/import-torrents'),
      import('../modals/export-configuration/export-configuration'),
      import('../modals/import-configuration/import-configuration'),
      import('../modals/torrent-exists/torrent-exists'),
      import('../modals/credential-prompt/credential-prompt'),
    ]);
  });

  beforeEach(() => {
    commands$ = new Subject();
    commandBusEmit = vi.fn();
    setInputSpy = vi.fn();

    mockPollingService = {
      pause: vi.fn().mockReturnValue(Symbol('pause-token')),
      resume: vi.fn(),
      isInitialLoading$: new BehaviorSubject<boolean>(false),
    };
    gridSettings$ = new BehaviorSubject<{ pausePollingOnModal: boolean }>({
      pausePollingOnModal: false,
    });

    mockModalService = {
      activeInstances: new Subject(),
      hasOpenModals: vi.fn().mockReturnValue(false),
      open: vi.fn().mockReturnValue({
        componentInstance: {},
        _contentRef: { componentRef: { setInput: setInputSpy } },
        result: Promise.resolve({}),
      }),
    };

    selectionStore = {
      selected: signal([{ hash: 'abc' }]),
      selectedHashes: signal(['abc']),
    };

    confirmServiceConfirm = vi.fn().mockResolvedValue(true);
    routerNavigate = vi.fn().mockResolvedValue(true);
    qbAuthLogout = vi.fn().mockResolvedValue(undefined);
    serverStoreService = {
      currentServerId: signal('server-1'),
      currentServer: signal({ id: 'server-1', name: 'Test Server' }),
      servers: signal([]),
      select: vi.fn(),
      suppressAutoLoginUntilManualConnect: vi.fn(),
      clearSelection: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        UiCommandHandlerService,
        { provide: NgbModal, useValue: mockModalService },
        {
          provide: CommandBusService,
          useValue: { commands$: commands$.asObservable(), emit: commandBusEmit },
        },
        { provide: SelectionStoreService, useValue: selectionStore },
        {
          provide: PathService,
          useValue: { resolveLocalPath: vi.fn().mockResolvedValue('/local/path') },
        },
        { provide: ToastService, useValue: { danger: vi.fn(), info: vi.fn() } },
        { provide: ElectronService, useValue: { showItemInFolder: vi.fn(), openPath: vi.fn() } },
        {
          provide: QbService,
          useValue: {
            torrents: { files: vi.fn().mockResolvedValue([{ name: 'file.mkv' }]) },
            auth: { hasCookie: vi.fn(), login: vi.fn(), logout: qbAuthLogout },
          },
        },
        { provide: ServerStoreService, useValue: serverStoreService },
        {
          provide: TorrentListGridSettingsService,
          useValue: { asObservable: vi.fn().mockReturnValue(gridSettings$.asObservable()) },
        },
        { provide: ConfirmService, useValue: { confirm: confirmServiceConfirm } },
        { provide: Router, useValue: { navigate: routerNavigate } },
        {
          provide: QbPollingService,
          useValue: mockPollingService,
        },
      ],
    });

    service = TestBed.inject(UiCommandHandlerService);
    service.start();
  });

  it('should only process UI_ commands (ignore others)', () => {
    commands$.next({ type: 'SERVER_ADDED', id: '1' });
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('should open DeleteTorrent modal for UI_TORRENT_DELETE_REQUEST', async () => {
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', defaultRemoveFiles: false });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  it('should not open DeleteTorrent modal when selection is empty and no hashes override is given', () => {
    selectionStore.selectedHashes.set([]);
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', defaultRemoveFiles: false });
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('should open DeleteTorrent modal when hashes are provided even if selection is empty', async () => {
    selectionStore.selectedHashes.set([]);
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', hashes: ['xyz'] });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  it('should forward the hashes override into the emitted TORRENT_DELETE_CONFIRM command', async () => {
    mockModalService.open.mockReturnValueOnce({
      componentInstance: {},
      _contentRef: { componentRef: { setInput: setInputSpy } },
      result: Promise.resolve({ removeFiles: true }),
    });

    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', hashes: ['xyz'] });
    await flushPromises();

    expect(commandBusEmit).toHaveBeenCalledWith({
      type: 'TORRENT_DELETE_CONFIRM',
      removeFiles: true,
      hashes: ['xyz'],
    });
  });

  it('should forward undefined hashes into TORRENT_DELETE_CONFIRM when no override is given', async () => {
    mockModalService.open.mockReturnValueOnce({
      componentInstance: {},
      _contentRef: { componentRef: { setInput: setInputSpy } },
      result: Promise.resolve({ removeFiles: false }),
    });

    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST' });
    await flushPromises();

    expect(commandBusEmit).toHaveBeenCalledWith({
      type: 'TORRENT_DELETE_CONFIRM',
      removeFiles: false,
      hashes: undefined,
    });
  });

  it('should set the hashes input on the DeleteTorrent modal when an override is given', async () => {
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', hashes: ['xyz'] });
    await flushPromises();
    expect(setInputSpy).toHaveBeenCalledWith('hashes', ['xyz']);
  });

  it('should not set the hashes input on the DeleteTorrent modal when no override is given', async () => {
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', defaultRemoveFiles: false });
    await flushPromises();
    const hashesCalls = setInputSpy.mock.calls.filter(([inputName]) => inputName === 'hashes');
    expect(hashesCalls).toHaveLength(0);
  });

  it('navigates to the default settings pane for UI_OPEN_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings', 'general']);
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('navigates to the requested pane for UI_OPEN_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_SETTINGS', pane: 'notifications' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings', 'notifications']);
  });

  it('UI_OPEN_SETTINGS goes to the platform settings path', async () => {
    const platform = TestBed.inject(PlatformService) as { settingsPath: string };
    platform.settingsPath = '/pages/mobile-settings';

    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages/mobile-settings']);
  });

  it('ignores UI_OPEN_SETTINGS while a modal is open', async () => {
    mockModalService.hasOpenModals.mockReturnValue(true);

    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).not.toHaveBeenCalled();
  });

  it('should navigate to the selected view for UI_VIEW_SELECT', async () => {
    commands$.next({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
    await flushPromises();
    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'torrent-list']);
  });

  it('navigates to the default qBittorrent settings pane for UI_OPEN_QB_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_QB_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'qb-settings', 'bandwidth']);
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('navigates to the requested pane for UI_OPEN_QB_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_QB_SETTINGS', pane: 'storage' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'qb-settings', 'storage']);
  });

  it('ignores UI_OPEN_QB_SETTINGS while a modal is open', async () => {
    mockModalService.hasOpenModals.mockReturnValue(true);

    commands$.next({ type: 'UI_OPEN_QB_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).not.toHaveBeenCalled();
  });

  it('should open About modal for UI_OPEN_ABOUT', async () => {
    commands$.next({ type: 'UI_OPEN_ABOUT' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  describe('UI_DISCONNECT', () => {
    it('should ask for confirmation naming the current server', async () => {
      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(confirmServiceConfirm).toHaveBeenCalledWith(
        'services.ui-command-handler.disconnect-confirm.title',
        {
          text: 'services.ui-command-handler.disconnect-confirm.message',
          data: { name: 'Test Server' },
        },
        'general.button.disconnect',
        undefined,
        undefined,
        expect.objectContaining({ iconName: 'right-from-bracket' }),
      );
    });

    it('should log out, suppress auto-login, clear the selected server, and navigate to /login when confirmed', async () => {
      confirmServiceConfirm.mockResolvedValue(true);

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(qbAuthLogout).toHaveBeenCalledWith('server-1');
      expect(serverStoreService.suppressAutoLoginUntilManualConnect).toHaveBeenCalled();
      expect(serverStoreService.clearSelection).toHaveBeenCalled();
      expect(routerNavigate).toHaveBeenCalledWith(['/login']);
    });

    it('leaves a settings page first and logs out only once leaving is allowed', async () => {
      confirmServiceConfirm.mockResolvedValue(true);
      (TestBed.inject(Router) as any).url = '/pages/qb-settings/storage';

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(routerNavigate.mock.calls[0]).toEqual([['/pages', 'torrent-list']]);
      expect(qbAuthLogout).toHaveBeenCalledWith('server-1');
      expect(routerNavigate).toHaveBeenLastCalledWith(['/login']);
    });

    it('keeps the session when the unsaved-changes guard keeps the user on the settings page', async () => {
      confirmServiceConfirm.mockResolvedValue(true);
      (TestBed.inject(Router) as any).url = '/pages/settings/general';
      routerNavigate.mockResolvedValueOnce(false);

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(qbAuthLogout).not.toHaveBeenCalled();
      expect(serverStoreService.clearSelection).not.toHaveBeenCalled();
      expect(routerNavigate).not.toHaveBeenCalledWith(['/login']);
    });

    it('leaves the mobile settings page first and keeps the session when the guard refuses', async () => {
      confirmServiceConfirm.mockResolvedValue(true);
      (TestBed.inject(Router) as any).url = '/pages/mobile-settings/general';
      routerNavigate.mockResolvedValueOnce(false);

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(routerNavigate.mock.calls[0]).toEqual([['/pages', 'torrent-list']]);
      expect(qbAuthLogout).not.toHaveBeenCalled();
      expect(serverStoreService.clearSelection).not.toHaveBeenCalled();
      expect(routerNavigate).not.toHaveBeenCalledWith(['/login']);
    });

    it('leaves the mobile settings page first and logs out once leaving is allowed', async () => {
      confirmServiceConfirm.mockResolvedValue(true);
      (TestBed.inject(Router) as any).url = '/pages/mobile-settings/general';

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(routerNavigate.mock.calls[0]).toEqual([['/pages', 'torrent-list']]);
      expect(qbAuthLogout).toHaveBeenCalledWith('server-1');
    });

    it('should do nothing when the confirmation is declined', async () => {
      confirmServiceConfirm.mockResolvedValue(false);

      commands$.next({ type: 'UI_DISCONNECT' });
      await flushPromises();

      expect(qbAuthLogout).not.toHaveBeenCalled();
      expect(serverStoreService.suppressAutoLoginUntilManualConnect).not.toHaveBeenCalled();
      expect(serverStoreService.clearSelection).not.toHaveBeenCalled();
      expect(routerNavigate).not.toHaveBeenCalled();
    });
  });

  describe('UI_QUIT', () => {
    it('should ask for confirmation', async () => {
      commands$.next({ type: 'UI_QUIT' });
      await flushPromises();

      expect(confirmServiceConfirm).toHaveBeenCalledWith(
        'services.ui-command-handler.quit-confirm.title',
        'services.ui-command-handler.quit-confirm.message',
        'general.button.quit',
        undefined,
        undefined,
        expect.objectContaining({ iconName: 'right-from-bracket' }),
      );
    });

    it('should quit the app when confirmed', async () => {
      confirmServiceConfirm.mockResolvedValue(true);
      const quitSpy = vi.spyOn(window.bitbutler.electron, 'quit');

      commands$.next({ type: 'UI_QUIT' });
      await flushPromises();

      expect(quitSpy).toHaveBeenCalled();
    });

    it('should do nothing when the confirmation is declined', async () => {
      confirmServiceConfirm.mockResolvedValue(false);
      const quitSpy = vi.spyOn(window.bitbutler.electron, 'quit');

      commands$.next({ type: 'UI_QUIT' });
      await flushPromises();

      expect(quitSpy).not.toHaveBeenCalled();
    });
  });

  it('should open AddTorrent modal for UI_ADD_TORRENT', async () => {
    commands$.next({ type: 'UI_ADD_TORRENT' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  describe('command serialization', () => {
    it('should not start handling a later command until an earlier command has fully settled', async () => {
      // Spies directly on the private per-command handler concatMap projects through, so this
      // exercises the actual RxJS composition rather than racing real dynamic-import timing
      // (which the Angular/Vitest integration doesn't allow mocking for relative specifiers).
      const original = (service as unknown as { handleCommand: (cmd: unknown) => Promise<void> })[
        'handleCommand'
      ].bind(service);
      let releaseFirst!: () => void;
      const gate = new Promise<void>((resolve) => (releaseFirst = resolve));

      const handleCommandSpy = vi
        .spyOn(
          service as unknown as { handleCommand: (cmd: unknown) => Promise<void> },
          'handleCommand',
        )
        .mockImplementationOnce(async (command: unknown) => {
          await gate;
          return original(command);
        });

      commands$.next({ type: 'UI_ADD_TORRENT' }); // gated - blocks on `gate`
      commands$.next({ type: 'UI_OPEN_ABOUT' }); // must queue behind it, not run concurrently

      await flushPromises();
      // The second command's handler must not have been invoked yet while the first is still
      // pending - that's the exact interleaving that let a duplicate/interleaved modal open.
      expect(handleCommandSpy).toHaveBeenCalledTimes(1);
      expect(mockModalService.open).not.toHaveBeenCalled();

      releaseFirst();
      await flushPromises();

      expect(handleCommandSpy).toHaveBeenCalledTimes(2);
      expect(mockModalService.open).toHaveBeenCalledTimes(2);
    });

    it('should still process a later command after an earlier one throws', async () => {
      mockModalService.open.mockImplementationOnce(() => {
        throw new Error('boom');
      });

      commands$.next({ type: 'UI_OPEN_ABOUT' });
      commands$.next({ type: 'UI_OPEN_ABOUT' });
      await flushPromises();

      expect(mockModalService.open).toHaveBeenCalledTimes(2);
    });
  });

  it('should open ImportTorrents modal at xl size for UI_IMPORT_TORRENTS', async () => {
    commands$.next({ type: 'UI_IMPORT_TORRENTS' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ size: 'xl', scrollable: true }),
    );
  });

  it('should open ExportConfiguration modal for UI_EXPORT_CONFIGURATION', async () => {
    const { ExportConfiguration } =
      await import('../modals/export-configuration/export-configuration');

    commands$.next({ type: 'UI_EXPORT_CONFIGURATION' });
    await flushPromises();

    expect(mockModalService.open).toHaveBeenCalledWith(
      ExportConfiguration,
      expect.objectContaining({ size: 'md' }),
    );
  });

  it('should open ImportConfiguration modal with the bbcPath input for UI_IMPORT_CONFIGURATION', async () => {
    const { ImportConfiguration } =
      await import('../modals/import-configuration/import-configuration');

    commands$.next({ type: 'UI_IMPORT_CONFIGURATION', bbcPath: '/tmp/a.bbc' });
    await flushPromises();

    expect(mockModalService.open).toHaveBeenCalledWith(
      ImportConfiguration,
      expect.objectContaining({ size: 'lg', scrollable: true }),
    );
    expect(setInputSpy).toHaveBeenCalledWith('bbcPath', '/tmp/a.bbc');
  });

  it('should pass serversOnly to the ImportConfiguration modal when requested', async () => {
    commands$.next({ type: 'UI_IMPORT_CONFIGURATION', bbcPath: '/tmp/a.bbc', serversOnly: true });
    await flushPromises();

    expect(setInputSpy).toHaveBeenCalledWith('serversOnly', true);
  });

  it('should not set serversOnly for a full import', async () => {
    commands$.next({ type: 'UI_IMPORT_CONFIGURATION', bbcPath: '/tmp/a.bbc' });
    await flushPromises();

    expect(setInputSpy).not.toHaveBeenCalledWith('serversOnly', expect.anything());
  });

  it('should not open a second ImportConfiguration modal while one is already open', async () => {
    const { ImportConfiguration } =
      await import('../modals/import-configuration/import-configuration');
    mockModalService.activeInstances.next([
      { componentInstance: Object.create(ImportConfiguration.prototype) },
    ]);

    commands$.next({ type: 'UI_IMPORT_CONFIGURATION', bbcPath: '/tmp/a.bbc' });
    await flushPromises();

    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('logs the error and shows a danger toast when opening the destination fails', async () => {
    const qbServiceMock = TestBed.inject(QbService) as any;
    qbServiceMock.torrents.files.mockRejectedValue(new Error('files lookup failed'));
    const toastServiceMock = TestBed.inject(ToastService) as any;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    commands$.next({ type: 'UI_OPEN_DESTINATION', hash: 'hash1', remotePath: '/data/movies' });
    await flushPromises();

    expect(errorSpy).toHaveBeenCalledWith(
      UiCommandHandlerService.name,
      'UI_OPEN_DESTINATION',
      expect.any(Error),
    );
    expect(toastServiceMock.danger).toHaveBeenCalledWith('files lookup failed');
  });

  it('should not open TorrentDetails when hash is missing for UI_OPEN_TORRENT_DETAILS', () => {
    commands$.next({ type: 'UI_OPEN_TORRENT_DETAILS', hash: null });
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('should open TorrentDetails when hash is provided for UI_OPEN_TORRENT_DETAILS', async () => {
    commands$.next({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'abc123' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  describe('TorrentDetails full screen', () => {
    const openers = [
      { type: 'UI_OPEN_TORRENT_DETAILS', hash: 'abc123' },
      { type: 'UI_RENAME_FILES', hash: 'abc123' },
    ];

    for (const command of openers) {
      it(`opens torrent details full screen at every width on mobile platform (${command.type})`, async () => {
        (TestBed.inject(PlatformService) as { isMobile: boolean }).isMobile = true;
        commands$.next(command);
        await flushPromises();
        expect(mockModalService.open).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ fullscreen: true }),
        );
      });

      it(`keeps md full screen for torrent details on desktop platform (${command.type})`, async () => {
        (TestBed.inject(PlatformService) as { isMobile: boolean }).isMobile = false;
        commands$.next(command);
        await flushPromises();
        expect(mockModalService.open).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({ fullscreen: 'md' }),
        );
      });
    }
  });

  it('should open TorrentExists modal for UI_TORRENT_EXISTS', async () => {
    commands$.next({ type: 'UI_TORRENT_EXISTS', hash: 'abc123', originalPath: '/tmp/a.torrent' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
    expect(setInputSpy).toHaveBeenCalledWith('hash', 'abc123');
    expect(setInputSpy).toHaveBeenCalledWith('originalPath', '/tmp/a.torrent');
  });

  it('should not open a second TorrentExists modal while one is already open', async () => {
    const { TorrentExists } = await import('../modals/torrent-exists/torrent-exists');

    commands$.next({ type: 'UI_TORRENT_EXISTS', hash: 'abc123', originalPath: null });
    await flushPromises();
    mockModalService.open.mockClear();
    mockModalService.activeInstances.next([
      { componentInstance: Object.create(TorrentExists.prototype) },
    ]);

    commands$.next({ type: 'UI_TORRENT_EXISTS', hash: 'def456', originalPath: null });
    await flushPromises();

    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('should open UpdateAvailable modal with the update input for UI_UPDATE_AVAILABLE', async () => {
    const update = { releases: [], updateAvailable: true } as any;
    commands$.next({ type: 'UI_UPDATE_AVAILABLE', update });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
    expect(setInputSpy).toHaveBeenCalledWith('update', update);
  });

  it('should open ServerEditor modal for UI_SERVER_EDITOR_OPEN', async () => {
    commands$.next({ type: 'UI_SERVER_EDITOR_OPEN' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
  });

  it('should open SetPath modal with pathType "save" for UI_SET_SAVE_PATH', async () => {
    commands$.next({ type: 'UI_SET_SAVE_PATH', torrent: { hash: 'abc' } });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
    expect(setInputSpy).toHaveBeenCalledWith('pathType', 'save');
  });

  it('should open SetPath modal with pathType "download" for UI_SET_DOWNLOAD_PATH', async () => {
    commands$.next({ type: 'UI_SET_DOWNLOAD_PATH', torrent: { hash: 'abc' } });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalled();
    expect(setInputSpy).toHaveBeenCalledWith('pathType', 'download');
  });

  describe('UI_SERVER_SWITCH', () => {
    let qbAuthMock: { hasCookie: ReturnType<typeof vi.fn>; login: ReturnType<typeof vi.fn> };
    let serverStoreMock: {
      servers: ReturnType<typeof signal<any[]>>;
      select: ReturnType<typeof vi.fn>;
      currentServerId: ReturnType<typeof signal<string | null>>;
    };
    let toastMock: { danger: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

    function loaderRef() {
      return { close: vi.fn() };
    }

    function credentialRef(result: Promise<unknown>) {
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

    function setServer(overrides: Record<string, unknown> = {}) {
      serverStoreMock.servers.set([
        {
          id: 'server-1',
          name: 'My Server',
          host: 'localhost',
          port: 8080,
          protocol: 'http',
          username: '',
          has_password: false,
          ...overrides,
        },
      ]);
    }

    beforeEach(() => {
      qbAuthMock = (TestBed.inject(QbService) as any).auth;
      serverStoreMock = TestBed.inject(ServerStoreService) as any;
      toastMock = TestBed.inject(ToastService) as any;
    });

    it('leaves a settings page before switching servers', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(true);
      mockModalService.open.mockReturnValueOnce(loaderRef());
      (TestBed.inject(Router) as any).url = '/pages/qb-settings/bandwidth';

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'torrent-list']);
      expect(serverStoreMock.select).toHaveBeenCalledWith('server-1');
    });

    it('does not switch servers when the user stays on an unsaved settings page', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(true);
      (TestBed.inject(Router) as any).url = '/pages/settings/polling';
      routerNavigate.mockResolvedValueOnce(false);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(serverStoreMock.select).not.toHaveBeenCalled();
      expect(qbAuthMock.hasCookie).not.toHaveBeenCalled();
      expect(mockModalService.open).not.toHaveBeenCalled();
    });

    it('opens the credential prompt when there is no session and credentials are missing', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(false);
      const cancelled = Promise.reject(undefined);
      cancelled.catch(() => {});
      const firstLoader = loaderRef();
      mockModalService.open
        .mockReturnValueOnce(firstLoader)
        .mockReturnValueOnce(credentialRef(cancelled));

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(mockModalService.open).toHaveBeenCalledTimes(2);
      expect(firstLoader.close).toHaveBeenCalledTimes(1);
      // Proves the loader was closed *before* the credential prompt opened, not just that
      // both happened - a stacking regression (skipping the close) would fail this.
      const closeOrder = firstLoader.close.mock.invocationCallOrder[0];
      const promptOpenOrder = mockModalService.open.mock.invocationCallOrder[1];
      expect(closeOrder).toBeLessThan(promptOpenOrder);
      expect(qbAuthMock.login).not.toHaveBeenCalled();
    });

    it('keeps the loader open until the new server finishes its initial maindata load', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(true);
      const loader = loaderRef();
      mockModalService.open.mockReturnValueOnce(loader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      // The server has already been selected, but the new server's maindata is still
      // streaming in - the loader must stay open so stale torrents are never shown alone.
      expect(serverStoreMock.select).toHaveBeenCalledWith('server-1');
      expect(loader.close).not.toHaveBeenCalled();

      mockPollingService.isInitialLoading$.next(true);
      mockPollingService.isInitialLoading$.next(false);
      await flushPromises();

      expect(loader.close).toHaveBeenCalledTimes(1);
    });

    it('skips the credential prompt when a session already exists', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(true);
      const loader = loaderRef();
      mockModalService.open.mockReturnValueOnce(loader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();
      mockPollingService.isInitialLoading$.next(true);
      mockPollingService.isInitialLoading$.next(false);
      await flushPromises();

      expect(mockModalService.open).toHaveBeenCalledTimes(1);
      expect(qbAuthMock.login).not.toHaveBeenCalled();
      expect(serverStoreMock.select).toHaveBeenCalledWith('server-1');
      expect(loader.close).toHaveBeenCalledTimes(1);
    });

    it('skips the credential prompt when credentials are already saved', async () => {
      setServer({ username: 'admin', has_password: true });
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockResolvedValue({ loggedIn: true });
      const loader = loaderRef();
      mockModalService.open.mockReturnValueOnce(loader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();
      mockPollingService.isInitialLoading$.next(true);
      mockPollingService.isInitialLoading$.next(false);
      await flushPromises();

      expect(mockModalService.open).toHaveBeenCalledTimes(1);
      expect(qbAuthMock.login).toHaveBeenCalledWith('server-1', undefined, undefined);
      expect(loader.close).toHaveBeenCalledTimes(1);
    });

    it('persists credentials and logs in with no runtime args when the prompt saves', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockResolvedValue({ loggedIn: true });
      const updateSpy = vi
        .spyOn(window.bitbutler.server, 'update')
        .mockResolvedValue({ updated: true });
      const firstLoader = loaderRef();
      const reopenedLoader = loaderRef();
      mockModalService.open
        .mockReturnValueOnce(firstLoader)
        .mockReturnValueOnce(
          credentialRef(Promise.resolve({ username: 'admin', password: 'secret', save: true })),
        )
        .mockReturnValueOnce(reopenedLoader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();
      mockPollingService.isInitialLoading$.next(true);
      mockPollingService.isInitialLoading$.next(false);
      await flushPromises();

      // Proves the loader is genuinely reopened after the prompt resolves - a regression
      // that silently dropped the `appLoaderModal = openLoader()` reopen line would still
      // satisfy the credential/login assertions below, but would fail this call count.
      expect(mockModalService.open).toHaveBeenCalledTimes(3);
      expect(firstLoader.close).toHaveBeenCalledTimes(1);
      expect(reopenedLoader.close).toHaveBeenCalledTimes(1);
      expect(updateSpy).toHaveBeenCalledWith({
        id: 'server-1',
        changes: { username: 'admin', password: 'secret' },
      });
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'SERVER_UPDATED', id: 'server-1' });
      expect(qbAuthMock.login).toHaveBeenCalledWith('server-1', undefined, undefined);
    });

    it('logs in with the entered credentials without persisting when the prompt does not save', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockResolvedValue({ loggedIn: true });
      const updateSpy = vi.spyOn(window.bitbutler.server, 'update');
      const firstLoader = loaderRef();
      const reopenedLoader = loaderRef();
      mockModalService.open
        .mockReturnValueOnce(firstLoader)
        .mockReturnValueOnce(
          credentialRef(Promise.resolve({ username: 'admin', password: 'secret', save: false })),
        )
        .mockReturnValueOnce(reopenedLoader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();
      mockPollingService.isInitialLoading$.next(true);
      mockPollingService.isInitialLoading$.next(false);
      await flushPromises();

      expect(mockModalService.open).toHaveBeenCalledTimes(3);
      expect(firstLoader.close).toHaveBeenCalledTimes(1);
      expect(reopenedLoader.close).toHaveBeenCalledTimes(1);
      expect(updateSpy).not.toHaveBeenCalled();
      expect(qbAuthMock.login).toHaveBeenCalledWith('server-1', 'admin', 'secret');
    });

    it('aborts quietly without a toast when the credential prompt is cancelled', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(false);
      const cancelled = Promise.reject(undefined);
      cancelled.catch(() => {});
      const firstLoader = loaderRef();
      mockModalService.open
        .mockReturnValueOnce(firstLoader)
        .mockReturnValueOnce(credentialRef(cancelled));

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(qbAuthMock.login).not.toHaveBeenCalled();
      expect(toastMock.danger).not.toHaveBeenCalled();
      // The loader must close exactly once on the cancel path (no reopen, no double-close
      // via the nullable appLoaderModal pattern in the `finally` block).
      expect(mockModalService.open).toHaveBeenCalledTimes(2);
      expect(firstLoader.close).toHaveBeenCalledTimes(1);
    });

    it('shows a danger toast and falls back to the current server when login fails', async () => {
      setServer({ username: 'admin', has_password: true });
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockResolvedValue({ loggedIn: false });
      const loader = loaderRef();
      mockModalService.open.mockReturnValueOnce(loader);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(toastMock.danger).toHaveBeenCalledWith('"My Server"', expect.any(String));
      expect(loader.close).toHaveBeenCalledTimes(1);
    });
  });

  describe('pausePollingOnModal', () => {
    it('should not pause polling when setting is disabled and a modal opens', () => {
      gridSettings$.next({ pausePollingOnModal: false });
      mockModalService.activeInstances.next([{} as any]);
      expect(mockPollingService.pause).not.toHaveBeenCalled();
    });

    it('should pause polling when setting is enabled and a modal opens', () => {
      gridSettings$.next({ pausePollingOnModal: true });
      mockModalService.activeInstances.next([{} as any]);
      expect(mockPollingService.pause).toHaveBeenCalledTimes(1);
    });

    it('should resume polling with the correct token when the last modal closes', () => {
      const token = Symbol('test-token');
      mockPollingService.pause.mockReturnValueOnce(token);
      gridSettings$.next({ pausePollingOnModal: true });
      mockModalService.activeInstances.next([{} as any]);
      mockModalService.activeInstances.next([]);
      expect(mockPollingService.resume).toHaveBeenCalledWith(token);
    });

    it('should not call pause a second time when an additional modal opens while already paused', () => {
      gridSettings$.next({ pausePollingOnModal: true });
      mockModalService.activeInstances.next([{} as any]);
      mockModalService.activeInstances.next([{} as any, {} as any]);
      expect(mockPollingService.pause).toHaveBeenCalledTimes(1);
    });

    it('should resume polling when the service is destroyed while a modal is open', async () => {
      gridSettings$.next({ pausePollingOnModal: true });
      mockModalService.activeInstances.next([{} as any]);
      expect(mockPollingService.pause).toHaveBeenCalledTimes(1);
      expect(mockPollingService.resume).not.toHaveBeenCalled();

      await TestBed.resetTestingModule();

      expect(mockPollingService.resume).toHaveBeenCalledTimes(1);
    });
  });
});
