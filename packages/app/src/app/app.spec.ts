import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { NgSelectConfig } from '@ng-select/ng-select';
import { TranslateService } from '@ngx-translate/core';
import { TimeagoIntl, provideTimeago } from 'ngx-timeago';
import { Subject } from 'rxjs';
import { App } from './app';
import { Maindata } from './models/torrent.model';
import { CommandBusService } from './services/command-bus.service';
import { ConfigurationService } from './services/configuration.service';
import { DuplicateTorrentNoticeService } from './services/duplicate-torrent-notice.service';
import { OpenFilesService, PendingAddTorrent } from './services/open-files.service';
import { PlatformService } from './services/platform.service';
import { ToastService } from './services/toast.service';
import { TorrentFinishedEvent, TorrentStoreService } from './services/torrent-store.service';
import { UiCommandHandlerService } from './services/ui-command-handler.service';

const makeMaindata = (opts: Partial<Maindata>): Maindata =>
  ({
    rid: 1,
    full_update: false,
    torrents: {},
    torrents_removed: [],
    ...opts,
  }) as Maindata;

const makePendingDraft = (overrides: {
  originalPath: string;
  infoHashV1?: string;
}): PendingAddTorrent => ({
  draft: {
    source: 'startup',
    receivedAt: Date.now(),
    originalPath: overrides.originalPath,
    torrent: overrides.infoHashV1
      ? { name: 'Movie', totalSize: 100, infoHashV1: overrides.infoHashV1, files: [] }
      : undefined,
  },
  selected: { name: 'movie.torrent', path: overrides.originalPath },
});

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([
          { path: 'pages/torrent-list', component: App },
          { path: 'login', component: App },
        ]),
        provideTimeago({ intl: { provide: TimeagoIntl, useClass: TimeagoIntl } }),
        // Real UiCommandHandlerService would act on the commands emitted below (e.g. actually
        // opening NgbModal), which doesn't work once the test environment tears down. App's own
        // command-emitting logic is what these tests cover; modal-opening behavior for
        // UI_ADD_TORRENT is covered in ui-command-handler.service.spec.ts.
        { provide: UiCommandHandlerService, useValue: { start: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  describe('developer bar', () => {
    const show = async (isDev: boolean, appPlatform: 'desktop' | 'mobile') => {
      vi.spyOn(window.bitbutler.electron, 'isDev').mockResolvedValue(isDev);
      Object.defineProperty(TestBed.inject(PlatformService), 'platform', { value: appPlatform });
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      return fixture.nativeElement.querySelector('.bb-dev-bar') as HTMLElement | null;
    };
    const makesRoom = () => document.documentElement.classList.contains('bb-dev');

    afterEach(() => document.documentElement.classList.remove('bb-dev'));

    it('is not in the released app', async () => {
      expect(await show(false, 'desktop')).toBeNull();
      expect(makesRoom()).toBe(false);
    });

    it('says what it is on the desktop, and the pages make room for it', async () => {
      expect((await show(true, 'desktop'))?.textContent?.trim()).toBe('DEVELOPER');
      expect(makesRoom()).toBe(true);
    });

    it('is only a color behind the status bar of Android', async () => {
      expect((await show(true, 'mobile'))?.textContent?.trim()).toBe('');
      expect(makesRoom()).toBe(true);
    });
  });

  it('should show the finished toast with the finished category', () => {
    const finished$ = new Subject<TorrentFinishedEvent>();
    const torrentStore = TestBed.inject(TorrentStoreService);
    Object.defineProperty(torrentStore, 'finished$', { value: finished$.asObservable() });
    const showText = vi.spyOn(TestBed.inject(ToastService), 'showText').mockReturnValue('');

    TestBed.createComponent(App);
    finished$.next({
      hash: 'abc',
      torrent: { name: 'Movie' },
      ts: Date.now(),
    } as TorrentFinishedEvent);

    expect(showText).toHaveBeenCalledWith('Movie', {
      title: 'app.success.finished-downloading',
      type: 'success',
      category: 'finished',
    });
  });

  it('should show the pending import confirmation toast on startup', () => {
    const configurationService = TestBed.inject(ConfigurationService);
    const showPending = vi
      .spyOn(configurationService, 'showImportedToastIfPending')
      .mockImplementation(() => {});

    TestBed.createComponent(App);

    expect(showPending).toHaveBeenCalledTimes(1);
  });

  it('should configure ng-select labels from translations', () => {
    TestBed.createComponent(App);

    const ngSelectConfig = TestBed.inject(NgSelectConfig);

    expect(ngSelectConfig.addTagText).toBe('general.form.ng-select.add-tag');
    expect(ngSelectConfig.clearAllText).toBe('general.form.ng-select.clear-all');
    expect(ngSelectConfig.loadingText).toBe('general.form.ng-select.loading');
    expect(ngSelectConfig.notFoundText).toBe('general.form.ng-select.not-found');
    expect(ngSelectConfig.typeToSearchText).toBe('general.form.ng-select.type-to-search');
  });

  // Screen readers pick their voice from the page language, so it follows the UI language. The
  // app calls US English 'us'; the page needs a real language tag.
  it.each([
    ['hu', 'hu'],
    ['us', 'en'],
  ])('sets the page language when the UI switches to %s', (lang, expected) => {
    TestBed.createComponent(App);
    document.documentElement.lang = 'xx';

    TestBed.inject(TranslateService).use(lang);

    expect(document.documentElement.lang).toBe(expected);
  });

  it('should re-apply ng-select labels when the language changes', () => {
    TestBed.createComponent(App);

    const translateService = TestBed.inject(TranslateService);
    const instantSpy = vi.spyOn(translateService, 'instant');
    instantSpy.mockClear();

    translateService.use('hu');

    expect(instantSpy).toHaveBeenCalledWith('general.form.ng-select.add-tag');
    expect(instantSpy).toHaveBeenCalledWith('general.form.ng-select.clear-all');
    expect(instantSpy).toHaveBeenCalledWith('general.form.ng-select.loading');
    expect(instantSpy).toHaveBeenCalledWith('general.form.ng-select.not-found');
    expect(instantSpy).toHaveBeenCalledWith('general.form.ng-select.type-to-search');
  });

  it('opens the link dialog for links from another app once the list is loaded', () => {
    const fixture = TestBed.createComponent(App);
    const emitSpy = vi.spyOn(TestBed.inject(CommandBusService), 'emit');
    TestBed.inject(OpenFilesService).pendingLinks.set(['magnet:?a']);
    fixture.detectChanges();
    expect(emitSpy).not.toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'link' });

    TestBed.inject(TorrentStoreService).applyMaindata(
      makeMaindata({ full_update: true, torrents: {} }),
    );
    fixture.detectChanges();
    expect(emitSpy).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'link' });
  });

  describe('open files queue duplicate handling', () => {
    let showNotice: ReturnType<typeof vi.fn<DuplicateTorrentNoticeService['show']>>;
    let cleanUp: ReturnType<typeof vi.fn<DuplicateTorrentNoticeService['deleteSourceIfEnabled']>>;

    beforeEach(() => {
      const notice = TestBed.inject(DuplicateTorrentNoticeService);
      showNotice = vi.fn<DuplicateTorrentNoticeService['show']>();
      cleanUp = vi
        .fn<DuplicateTorrentNoticeService['deleteSourceIfEnabled']>()
        .mockResolvedValue(undefined);
      notice.show = showNotice;
      notice.deleteSourceIfEnabled = cleanUp;
    });

    it('should show the duplicate notice and consume the draft, without opening AddTorrent, when the front item is already in the list', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      torrentStoreService.applyMaindata(
        makeMaindata({ full_update: true, torrents: { abc123: { name: 'Movie' } as any } }),
      );

      openFilesService.pendingDrafts.set([
        makePendingDraft({ originalPath: '/tmp/movie.torrent', infoHashV1: 'ABC123' }),
      ]);

      fixture.detectChanges();

      expect(showNotice).toHaveBeenCalledWith('abc123', 'Movie', expect.anything());
      expect(cleanUp).toHaveBeenCalledWith('/tmp/movie.torrent');
      expect(emitSpy).not.toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });
      expect(openFilesService.pendingDrafts()).toEqual([]);
    });

    it('should skip every leading duplicate and open AddTorrent once a new torrent is reached', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      torrentStoreService.applyMaindata(
        makeMaindata({
          full_update: true,
          torrents: { abc123: { name: 'A' } as any, def456: { name: 'B' } as any },
        }),
      );

      const newDraft = makePendingDraft({ originalPath: '/tmp/c.torrent', infoHashV1: 'NEW789' });
      openFilesService.pendingDrafts.set([
        makePendingDraft({ originalPath: '/tmp/a.torrent', infoHashV1: 'ABC123' }),
        makePendingDraft({ originalPath: '/tmp/b.torrent', infoHashV1: 'DEF456' }),
        newDraft,
      ]);

      fixture.detectChanges();

      expect(showNotice).toHaveBeenCalledWith('abc123', 'Movie', expect.anything());
      expect(cleanUp).toHaveBeenCalledWith('/tmp/a.torrent');
      expect(showNotice).toHaveBeenCalledWith('def456', 'Movie', expect.anything());
      expect(cleanUp).toHaveBeenCalledWith('/tmp/b.torrent');
      expect(emitSpy).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });
      expect(openFilesService.pendingDrafts()).toEqual([newDraft]);
    });

    it('should emit UI_ADD_TORRENT directly when the front item is a new torrent', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      torrentStoreService.applyMaindata(makeMaindata({ full_update: true }));

      openFilesService.pendingDrafts.set([
        makePendingDraft({ originalPath: '/tmp/new.torrent', infoHashV1: 'NEW789' }),
      ]);

      fixture.detectChanges();

      expect(emitSpy).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });
      expect(openFilesService.pendingDrafts().length).toBe(1);
    });

    it('should check a torrent that joins the queue while the dialog is open with another one', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      torrentStoreService.applyMaindata(
        makeMaindata({ full_update: true, torrents: { abc123: { name: 'Movie' } as any } }),
      );
      const open = makePendingDraft({ originalPath: '/tmp/new.torrent', infoHashV1: 'NEW789' });
      const other = makePendingDraft({ originalPath: '/tmp/other.torrent', infoHashV1: 'OTHER1' });
      openFilesService.pendingDrafts.set([open]);
      fixture.detectChanges();

      openFilesService.pendingDrafts.set([
        open,
        makePendingDraft({ originalPath: '/tmp/movie.torrent', infoHashV1: 'ABC123' }),
        other,
      ]);
      fixture.detectChanges();

      expect(showNotice).toHaveBeenCalledTimes(1);
      expect(showNotice).toHaveBeenCalledWith('abc123', 'Movie', expect.anything());
      expect(cleanUp).toHaveBeenCalledWith('/tmp/movie.torrent');
      expect(openFilesService.pendingDrafts()).toEqual([open, other]);

      // Another client adds the one that waits.
      torrentStoreService.applyMaindata(
        makeMaindata({ torrents: { other1: { name: 'Other' } as any } }),
      );
      fixture.detectChanges();

      expect(showNotice).toHaveBeenCalledTimes(2);
      expect(openFilesService.pendingDrafts()).toEqual([open]);
    });

    it('should not re-check a routed draft when the store catches up while it is still queued (mid-add poll race)', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      torrentStoreService.applyMaindata(makeMaindata({ full_update: true }));

      const draft = makePendingDraft({ originalPath: '/tmp/new.torrent', infoHashV1: 'NEW789' });
      openFilesService.pendingDrafts.set([draft]);

      fixture.detectChanges();

      expect(emitSpy).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });
      expect(openFilesService.pendingDrafts()).toEqual([draft]);

      emitSpy.mockClear();

      // Simulate a background maindata poll landing while AddTorrent is still finishing up for
      // this same draft (e.g. post-add renaming/priority calls) and now reporting the torrent
      // this draft itself just added as present in the store.
      torrentStoreService.applyMaindata(
        makeMaindata({ full_update: true, torrents: { new789: { name: 'New' } as any } }),
      );

      fixture.detectChanges();

      expect(emitSpy).not.toHaveBeenCalled();
      expect(openFilesService.pendingDrafts()).toEqual([draft]);
    });

    it('should re-check a torrent if it is queued again after its earlier draft left the queue', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const torrentStoreService = TestBed.inject(TorrentStoreService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      torrentStoreService.applyMaindata(makeMaindata({ full_update: true }));

      openFilesService.pendingDrafts.set([
        makePendingDraft({ originalPath: '/tmp/new.torrent', infoHashV1: 'NEW789' }),
      ]);
      fixture.detectChanges();
      expect(emitSpy).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT' });

      // The draft leaves the queue (e.g. consumed after a successful add) and later the same
      // torrent is queued again - this time it should be re-checked against the store.
      openFilesService.pendingDrafts.set([]);
      fixture.detectChanges();

      torrentStoreService.applyMaindata(
        makeMaindata({ full_update: true, torrents: { new789: { name: 'New' } as any } }),
      );

      emitSpy.mockClear();
      const secondDraft = makePendingDraft({
        originalPath: '/tmp/new-again.torrent',
        infoHashV1: 'NEW789',
      });
      openFilesService.pendingDrafts.set([secondDraft]);
      fixture.detectChanges();

      expect(showNotice).toHaveBeenCalledWith('new789', 'Movie', expect.anything());
      expect(cleanUp).toHaveBeenCalledWith('/tmp/new-again.torrent');
      expect(openFilesService.pendingDrafts()).toEqual([]);
    });

    it('should not emit anything until the torrent store is primed', () => {
      const fixture = TestBed.createComponent(App);
      const openFilesService = TestBed.inject(OpenFilesService);
      const commandBusService = TestBed.inject(CommandBusService);
      const emitSpy = vi.spyOn(commandBusService, 'emit');

      openFilesService.pendingDrafts.set([
        makePendingDraft({ originalPath: '/tmp/new.torrent', infoHashV1: 'NEW789' }),
      ]);

      fixture.detectChanges();

      expect(emitSpy).not.toHaveBeenCalled();
    });
  });

  it('does not let a click on the backdrop close a dialog', () => {
    TestBed.createComponent(App);
    const config = TestBed.inject(NgbModalConfig);
    expect(config.backdrop).toBe('static');
    expect(config.keyboard).toBe(true);
  });

  describe('active view reporting', () => {
    it('notifies the main process of the active view when navigation reaches a /pages/* route', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      const router = TestBed.inject(Router);
      const setActiveSpy = vi.spyOn(window.bitbutler.view, 'setActive');

      await router.navigateByUrl('/pages/torrent-list');

      expect(setActiveSpy).toHaveBeenCalledWith('torrent-list');
    });

    it('does not notify the main process for a non-/pages/ route', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      const router = TestBed.inject(Router);
      const setActiveSpy = vi.spyOn(window.bitbutler.view, 'setActive');

      await router.navigateByUrl('/login');

      expect(setActiveSpy).not.toHaveBeenCalled();
    });

    it('strips a query string from the reported view id', async () => {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      const router = TestBed.inject(Router);
      const setActiveSpy = vi.spyOn(window.bitbutler.view, 'setActive');

      await router.navigateByUrl('/pages/torrent-list?tab=general');

      expect(setActiveSpy).toHaveBeenCalledWith('torrent-list');
    });
  });
});
