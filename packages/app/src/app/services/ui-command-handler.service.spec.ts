import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { BehaviorSubject, Subject } from 'rxjs';
import { CommandBusService } from './command-bus.service';
import { ConfigurationService } from './configuration.service';
import { ConfirmService } from './confirm.service';
import { ElectronService } from './electron.service';
import { LocalNetworkService } from './local-network.service';
import { ModalLauncherService } from './modal-launcher.service';
import { ModalLeaveService } from './modal-leave.service';
import { OpenFilesService, PendingAddTorrent } from './open-files.service';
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
  let missingCapabilities: Set<string>;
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
  let closeAllModals: ReturnType<typeof vi.fn>;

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
      import('../modals/manage-servers/manage-servers'),
      import('../modals/export-torrents/export-torrents'),
      import('../modals/import-torrents/import-torrents'),
      import('../modals/import-configuration/import-configuration'),
      import('../modals/credential-prompt/credential-prompt'),
    ]);
  });

  beforeEach(() => {
    missingCapabilities = new Set();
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

    closeAllModals = vi.fn().mockResolvedValue(true);
    confirmServiceConfirm = vi.fn().mockResolvedValue(true);
    routerNavigate = vi.fn().mockResolvedValue(true);
    qbAuthLogout = vi.fn().mockResolvedValue(undefined);
    serverStoreService = {
      currentServerId: signal('server-1'),
      currentServer: signal({ id: 'server-1', name: 'Test Server' }),
      servers: signal([]),
      refresh: vi.fn().mockResolvedValue(undefined),
      select: vi.fn(),
      markSignedIn: vi.fn(),
      markSignedOut: vi.fn(),
      suppressAutoLoginUntilManualConnect: vi.fn(),
      clearSelection: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        UiCommandHandlerService,
        {
          provide: PlatformService,
          useValue: {
            can: (capability: string) => !missingCapabilities.has(capability),
            isPhone: () => false,
          },
        },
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
        { provide: ModalLeaveService, useValue: { closeAll: closeAllModals } },
        { provide: Router, useValue: { navigate: routerNavigate, url: '/pages/torrent-list' } },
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

  it('pins the selection at request time, so a later selection change cannot retarget the delete', async () => {
    let confirm!: (value: { removeFiles: boolean }) => void;
    mockModalService.open.mockReturnValueOnce({
      componentInstance: {},
      _contentRef: { componentRef: { setInput: setInputSpy } },
      result: new Promise((resolve) => (confirm = resolve)),
    });

    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST' });
    await flushPromises();
    expect(setInputSpy).toHaveBeenCalledWith('hashes', ['abc']);

    // e.g. a duplicate add selects another torrent while the dialog is open
    selectionStore.selectedHashes.set(['other']);
    confirm({ removeFiles: false });
    await flushPromises();

    expect(commandBusEmit).toHaveBeenCalledWith({
      type: 'TORRENT_DELETE_CONFIRM',
      removeFiles: false,
      hashes: ['abc'],
    });
  });

  it('should set the hashes input on the DeleteTorrent modal when an override is given', async () => {
    commands$.next({ type: 'UI_TORRENT_DELETE_REQUEST', hashes: ['xyz'] });
    await flushPromises();
    expect(setInputSpy).toHaveBeenCalledWith('hashes', ['xyz']);
  });

  it('navigates to the default settings pane for UI_OPEN_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings']);
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('navigates to the requested pane for UI_OPEN_SETTINGS', async () => {
    commands$.next({ type: 'UI_OPEN_SETTINGS', pane: 'notifications' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings', 'notifications']);
  });

  it('should navigate to the selected view for UI_VIEW_SELECT', async () => {
    (TestBed.inject(Router) as any).url = '/pages/settings/general';
    commands$.next({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
    await flushPromises();
    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'torrent-list']);
  });

  it('does nothing for UI_VIEW_SELECT when that view is already open', async () => {
    commands$.next({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
    await flushPromises();
    expect(closeAllModals).not.toHaveBeenCalled();
    expect(routerNavigate).not.toHaveBeenCalled();
  });

  it.each([
    { type: 'UI_VIEW_SELECT', viewId: 'settings' },
    { type: 'UI_OPEN_SETTINGS' },
    { type: 'UI_MANAGE_TAGS' },
    { type: 'UI_MANAGE_CATEGORIES' },
    { type: 'UI_MANAGE_SERVERS' },
  ])('closes the open dialogs before $type changes the view', async (command) => {
    commands$.next(command);
    await flushPromises();

    expect(closeAllModals).toHaveBeenCalledTimes(1);
    expect(closeAllModals.mock.invocationCallOrder[0]).toBeLessThan(
      routerNavigate.mock.invocationCallOrder[0],
    );
  });

  it('stays, and puts the menu mark back, when a dialog has to stay open', async () => {
    closeAllModals.mockResolvedValue(false);
    const setActive = vi.spyOn(window.bitbutler.view, 'setActive');

    commands$.next({ type: 'UI_VIEW_SELECT', viewId: 'settings' });
    await flushPromises();

    expect(routerNavigate).not.toHaveBeenCalled();
    expect(setActive).toHaveBeenCalledWith('torrent-list');
  });

  it('drops a second view change while the first one still asks', async () => {
    let answer!: (leave: boolean) => void;
    closeAllModals.mockReturnValue(new Promise<boolean>((resolve) => (answer = resolve)));

    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    commands$.next({ type: 'UI_MANAGE_TAGS' });
    answer(true);
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledTimes(1);
    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings']);
  });

  it('changes the view even while a queued command waits for an answer', async () => {
    confirmServiceConfirm.mockReturnValue(new Promise(() => undefined));
    commands$.next({ type: 'UI_QUIT' });
    await flushPromises();

    commands$.next({ type: 'UI_OPEN_SETTINGS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings']);
  });

  it.each([
    ['UI_MANAGE_TAGS', 'tags'],
    ['UI_MANAGE_CATEGORIES', 'categories'],
  ] as const)('%s navigates to the %s pane', async (type, pane) => {
    commands$.next({ type });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings', pane]);
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('navigates to the servers pane for UI_MANAGE_SERVERS', async () => {
    commands$.next({ type: 'UI_MANAGE_SERVERS' });
    await flushPromises();

    expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'settings', 'servers']);
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('opens the servers dialog for UI_MANAGE_SERVERS on the login page', async () => {
    (TestBed.inject(Router) as any).url = '/login';

    commands$.next({ type: 'UI_MANAGE_SERVERS' });
    await flushPromises();

    expect(mockModalService.open).toHaveBeenCalled();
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
      (TestBed.inject(Router) as any).url = '/pages/settings/storage';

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

  describe('add torrent input mode', () => {
    const waitingFile = {
      draft: { source: 'manual', receivedAt: 1, originalPath: '/tmp/a.torrent' },
      selected: { name: 'a.torrent', path: '/tmp/a.torrent' },
    } as PendingAddTorrent;

    it('passes the mode to the dialog', async () => {
      commands$.next({ type: 'UI_ADD_TORRENT', mode: 'link' });
      await flushPromises();
      expect(setInputSpy).toHaveBeenCalledWith('inputMode', 'link');
    });

    it('opens in file mode without one', async () => {
      commands$.next({ type: 'UI_ADD_TORRENT' });
      await flushPromises();
      expect(setInputSpy).toHaveBeenCalledWith('inputMode', 'file');
    });

    // A .torrent opened from the system while links are being typed has to wait for its turn.
    it.each(['link', 'folder'] as const)(
      'opens a waiting file after the %s dialog closes',
      async (mode) => {
        TestBed.inject(OpenFilesService).pendingDrafts.set([waitingFile]);
        commands$.next({ type: 'UI_ADD_TORRENT', mode });
        await flushPromises();
        expect(commandBusEmit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'file' });
      },
    );

    it('opens a waiting file after the link dialog is cancelled', async () => {
      mockModalService.open.mockReturnValueOnce({
        componentInstance: {},
        _contentRef: { componentRef: { setInput: setInputSpy } },
        result: Promise.reject(new Error('dismissed')),
      });
      TestBed.inject(OpenFilesService).pendingDrafts.set([waitingFile]);
      commands$.next({ type: 'UI_ADD_TORRENT', mode: 'link' });
      await flushPromises();
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'file' });
    });

    it('hands the waiting links to the link dialog', async () => {
      TestBed.inject(OpenFilesService).pendingLinks.set(['magnet:?a']);
      commands$.next({ type: 'UI_ADD_TORRENT', mode: 'link' });
      await flushPromises();
      expect(setInputSpy).toHaveBeenCalledWith('links', ['magnet:?a']);
      expect(commandBusEmit).not.toHaveBeenCalled();
    });

    it('uses the links of the command, and leaves the waiting ones for later', async () => {
      TestBed.inject(OpenFilesService).pendingLinks.set(['magnet:?a']);
      commands$.next({ type: 'UI_ADD_TORRENT', mode: 'link', links: ['magnet:?rss'] });
      await flushPromises();
      expect(setInputSpy).toHaveBeenCalledWith('links', ['magnet:?rss']);
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'link' });
    });

    it('opens waiting links after the file dialog closes', async () => {
      TestBed.inject(OpenFilesService).pendingLinks.set(['magnet:?a']);
      commands$.next({ type: 'UI_ADD_TORRENT' });
      await flushPromises();
      expect(commandBusEmit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'link' });
    });

    it('opens nothing more when no file is waiting', async () => {
      commands$.next({ type: 'UI_ADD_TORRENT', mode: 'link' });
      await flushPromises();
      expect(commandBusEmit).not.toHaveBeenCalled();
    });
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

  it('should open ImportTorrents modal at xl size with the archive for UI_IMPORT_TORRENTS', async () => {
    commands$.next({ type: 'UI_IMPORT_TORRENTS', bbePath: '/a.bbe' });
    await flushPromises();
    expect(mockModalService.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ size: 'xl', scrollable: true }),
    );
    expect(setInputSpy).toHaveBeenCalledWith('initialBbePath', '/a.bbe');
  });

  it('asks for the archive first when UI_IMPORT_TORRENTS comes without one', async () => {
    const picker = vi
      .spyOn(window.bitbutler.export, 'openBbePicker')
      .mockResolvedValue('/picked.bbe');

    commands$.next({ type: 'UI_IMPORT_TORRENTS' });
    await flushPromises();

    expect(picker).toHaveBeenCalled();
    expect(setInputSpy).toHaveBeenCalledWith('initialBbePath', '/picked.bbe');
  });

  it('opens nothing when the archive picker is cancelled', async () => {
    vi.spyOn(window.bitbutler.export, 'openBbePicker').mockResolvedValue(undefined);

    commands$.next({ type: 'UI_IMPORT_TORRENTS' });
    await flushPromises();

    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('saves the configuration straight away for UI_EXPORT_CONFIGURATION, without a dialog', async () => {
    const exportToFile = vi
      .spyOn(TestBed.inject(ConfigurationService), 'exportToFile')
      .mockResolvedValue(undefined);

    commands$.next({ type: 'UI_EXPORT_CONFIGURATION' });
    await flushPromises();

    expect(exportToFile).toHaveBeenCalled();
    expect(mockModalService.open).not.toHaveBeenCalled();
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

  it('opens the details at the note', async () => {
    const setInput = vi.fn();
    mockModalService.open.mockReturnValueOnce({
      componentInstance: {},
      result: Promise.resolve(),
      _contentRef: { componentRef: { setInput } },
    });
    commands$.next({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'abc123', focusNote: true });
    await vi.waitFor(() => expect(setInput).toHaveBeenCalledWith('context', { focusNote: true }));
  });

  it('opens the properties of the given torrents, and nothing without any', async () => {
    commands$.next({ type: 'UI_OPEN_TORRENT_PROPERTIES', hashes: [] });
    await flushPromises();
    expect(mockModalService.open).not.toHaveBeenCalled();
    commands$.next({ type: 'UI_OPEN_TORRENT_PROPERTIES', hashes: ['a', 'b'] });
    await vi.waitFor(() => expect(mockModalService.open).toHaveBeenCalled());
  });

  it('UI_IMPORT_TORRENTS and UI_EXPORT_TORRENTS do nothing without torrentArchive', async () => {
    missingCapabilities.add('torrentArchive');
    commands$.next({ type: 'UI_EXPORT_TORRENTS' });
    commands$.next({ type: 'UI_IMPORT_TORRENTS' });
    await flushPromises();
    expect(mockModalService.open).not.toHaveBeenCalled();
  });

  it('opens the export with the saved filter it was asked for', async () => {
    commands$.next({ type: 'UI_EXPORT_TORRENTS', savedFilterId: 'f1' });
    await vi.waitFor(() => expect(setInputSpy).toHaveBeenCalledWith('savedFilterId', 'f1'));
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

  // One or two fields: a small dialog, not a full screen page on a phone.
  it.each([
    [{ type: 'UI_RENAME_TORRENT', torrent: { hash: 'abc' } }, 'md'],
    [{ type: 'UI_SET_SAVE_PATH', torrent: { hash: 'abc' } }, 'lg'],
    [{ type: 'UI_SET_DOWNLOAD_PATH', torrent: { hash: 'abc' } }, 'lg'],
    [{ type: 'UI_SET_TORRENT_TAGS', torrent: { hash: 'abc' } }, 'md'],
    [{ type: 'UI_SET_TORRENT_CATEGORY', torrent: { hash: 'abc' } }, 'md'],
    [{ type: 'UI_LIMIT_TRANSFER', target: 'torrent', hashes: ['abc'] }, 'md'],
  ])('opens %o as a dialog', async (command, size) => {
    const open = vi.spyOn(TestBed.inject(ModalLauncherService), 'optionsFor');
    commands$.next(command as never);
    await flushPromises();

    expect(open).toHaveBeenCalledWith(expect.objectContaining({ kind: 'dialog' }));
    expect(mockModalService.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ size, fullscreen: false }),
    );
  });

  describe('UI_SERVER_SWITCH', () => {
    let qbAuthMock: { hasCookie: ReturnType<typeof vi.fn>; login: ReturnType<typeof vi.fn> };
    let serverStoreMock: {
      servers: ReturnType<typeof signal<any[]>>;
      select: ReturnType<typeof vi.fn>;
      markSignedIn: ReturnType<typeof vi.fn>;
      refresh: ReturnType<typeof vi.fn>;
      currentServerId: ReturnType<typeof signal<string | null>>;
    };
    let toastMock: { danger: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

    function loaderRef() {
      return { close: vi.fn(), result: new Promise(() => undefined) };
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
      (TestBed.inject(Router) as any).url = '/pages/settings/bandwidth';

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(routerNavigate).toHaveBeenCalledWith(['/pages', 'torrent-list']);
      expect(serverStoreMock.select).toHaveBeenCalledWith('server-1');
    });

    it('explains the local network permission first and lets it report the failure', async () => {
      setServer({ username: 'admin', has_password: true });
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockRejectedValue(new Error('timeout'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mockModalService.open.mockReturnValueOnce(loaderRef());
      const network = TestBed.inject(LocalNetworkService);
      const prepare = vi.spyOn(network, 'prepare').mockResolvedValue();
      const report = vi.spyOn(network, 'reportBlocked').mockResolvedValue(true);

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(prepare).toHaveBeenCalledWith('localhost');
      expect(report).toHaveBeenCalledOnce();
      expect(toastMock.danger).not.toHaveBeenCalled();
    });

    it('marks the server signed in after switching through an existing session', async () => {
      setServer();
      qbAuthMock.hasCookie.mockResolvedValue(true);
      mockModalService.open.mockReturnValueOnce(loaderRef());

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(qbAuthMock.login).not.toHaveBeenCalled();
      expect(serverStoreMock.markSignedIn).toHaveBeenCalledWith('server-1');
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

    it('reads the servers again after a login, which stored what the server supports', async () => {
      setServer({ username: 'admin', has_password: true });
      qbAuthMock.hasCookie.mockResolvedValue(false);
      qbAuthMock.login.mockResolvedValue({ loggedIn: true });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      serverStoreMock.refresh.mockRejectedValueOnce(new Error('boom'));
      mockModalService.open.mockReturnValueOnce(loaderRef());

      commands$.next({ type: 'UI_SERVER_SWITCH', id: 'server-1' });
      await flushPromises();

      expect(serverStoreMock.refresh).toHaveBeenCalled();
      expect(serverStoreMock.select).toHaveBeenCalledWith('server-1');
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
