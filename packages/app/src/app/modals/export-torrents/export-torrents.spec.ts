import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ExportService } from '../../services/export.service';
import { FilterService } from '../../services/filter.service';
import { QbService } from '../../services/qb.service';
import { SavedFiltersService } from '../../services/saved-filters.service';
import { SelectionStoreService } from '../../services/selection-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { footerOrder } from '../../test-utils/footer-order';
import { ExportTorrents } from './export-torrents';

describe('ExportTorrents', () => {
  let component: ExportTorrents;
  let fixture: ComponentFixture<ExportTorrents>;
  let serverStoreMock: {
    currentServer: ReturnType<typeof signal<any>>;
    refresh: ReturnType<typeof vi.fn>;
  };

  const maindata = vi.fn();
  const applyMaindata = vi.fn();
  const savedFilters = signal<{ id: string; name: string; hashes: string[] }[]>([]);
  const router = { url: '/pages/torrent-list' };

  function createFixture(): void {
    fixture = TestBed.createComponent(ExportTorrents);
    component = fixture.componentInstance;
  }

  beforeEach(async () => {
    router.url = '/pages/torrent-list';
    maindata.mockReset().mockResolvedValue({ full_update: true });
    applyMaindata.mockReset();
    savedFilters.set([]);
    serverStoreMock = {
      currentServer: signal(null),
      refresh: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [ExportTorrents],
      providers: [
        { provide: NgbActiveModal, useValue: { dismiss: vi.fn() } },
        {
          provide: ExportService,
          useValue: {
            exportPhase: signal('idle'),
            exportState: signal({ phase: 'idle', current: 0, total: 0, name: '', skipped: 0 }),
            startExport: vi.fn(),
            resetExport: vi.fn(),
          },
        },
        { provide: FilterService, useValue: { filtered: signal([]) } },
        { provide: SelectionStoreService, useValue: { selected: signal([]) } },
        {
          provide: TorrentStoreService,
          useValue: {
            applyMaindata,
            torrents: signal([]),
            categoriesMap: signal(new Map()),
            tagsSet: signal(new Set()),
          },
        },
        { provide: ServerStoreService, useValue: serverStoreMock },
        { provide: QbService, useValue: { sync: { maindata } } },
        {
          provide: SavedFiltersService,
          useValue: {
            filters: savedFilters,
            torrents: ({ hashes }: { hashes: string[] }) => hashes.map((hash) => ({ hash })),
          },
        },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    createFixture();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should default scope to all', () => {
    expect(component.exportForm.get('scope')?.value).toBe('all');
  });

  it('should compute hasSelection as false when selected is empty', () => {
    expect(component.hasSelection()).toBe(false);
  });

  describe('connection info', () => {
    function setCurrentServer(overrides: Record<string, unknown> = {}) {
      serverStoreMock.currentServer.set({
        id: 'srv-1',
        name: 'Local',
        host: 'localhost',
        protocol: 'http',
        port: 8080,
        export_available: null,
        webapi_version: null,
        qb_version: null,
        ...overrides,
      });
    }

    it('reads cached values synchronously, without an async call, when all fields are cached', () => {
      setCurrentServer({ export_available: 1, webapi_version: '2.9.3', qb_version: '4.6.0' });
      const getServerInfo = vi.spyOn(window.bitbutler.export, 'getServerInfo');

      createFixture();
      fixture.detectChanges();

      expect(getServerInfo).not.toHaveBeenCalled();
      expect(component.serverInfoLoading()).toBe(false);
      expect(component.serverInfo()).toEqual({
        webapiVersion: '2.9.3',
        qbVersion: '4.6.0',
        isFullMode: true,
      });
    });

    it('falls back to a live fetch and shows a loading state when a cached field is null', async () => {
      setCurrentServer({ export_available: null, webapi_version: null, qb_version: null });
      let resolveInfo!: (v: {
        webapiVersion: string;
        qbVersion: string;
        isFullMode: boolean;
      }) => void;
      const pending = new Promise<{
        webapiVersion: string;
        qbVersion: string;
        isFullMode: boolean;
      }>((resolve) => {
        resolveInfo = resolve;
      });
      vi.spyOn(window.bitbutler.export, 'getServerInfo').mockReturnValue(pending);

      createFixture();
      fixture.detectChanges();

      expect(component.serverInfoLoading()).toBe(true);

      resolveInfo({ webapiVersion: '2.9.3', qbVersion: '4.6.0', isFullMode: true });
      await pending;
      await Promise.resolve();

      expect(component.serverInfoLoading()).toBe(false);
      expect(component.serverInfo()).toEqual({
        webapiVersion: '2.9.3',
        qbVersion: '4.6.0',
        isFullMode: true,
      });
    });

    it('refreshes the store after a successful live fallback fetch, without writing connection info', async () => {
      setCurrentServer({ export_available: null, webapi_version: null, qb_version: null });
      const getServerInfo = vi.spyOn(window.bitbutler.export, 'getServerInfo').mockResolvedValue({
        webapiVersion: '2.9.3',
        qbVersion: '4.6.0',
        isFullMode: true,
      });

      createFixture();
      fixture.detectChanges();
      await vi.waitFor(() => expect(serverStoreMock.refresh).toHaveBeenCalled());

      expect(getServerInfo).toHaveBeenCalledWith('srv-1');
    });

    it('shows an error when the live fallback fetch fails', async () => {
      setCurrentServer({ export_available: null, webapi_version: null, qb_version: null });
      vi.spyOn(window.bitbutler.export, 'getServerInfo').mockRejectedValue(
        new Error('connection refused'),
      );

      createFixture();
      fixture.detectChanges();
      await vi.waitFor(() => expect(component.serverInfoLoading()).toBe(false));

      expect(component.serverInfoError()).toBe('connection refused');
    });
  });

  describe('saving', () => {
    const torrents = [
      { hash: 'a', category: 'iso', tags: 'x' },
      { hash: 'b', category: '', tags: '' },
    ];
    let pick: ReturnType<typeof vi.spyOn>;
    let start: ReturnType<typeof vi.spyOn>;
    const el = (): HTMLElement => fixture.nativeElement;

    beforeEach(() => {
      serverStoreMock.currentServer.set({
        id: 's1',
        name: 'My Box',
        protocol: 'http',
        host: 'h',
        port: 1,
      });
      (TestBed.inject(TorrentStoreService).torrents as ReturnType<typeof signal<any>>).set(
        torrents,
      );
      pick = vi
        .spyOn(window.bitbutler.export, 'pickSavePath')
        .mockResolvedValue({ destDir: '/backups', filename: 'mine' });
      start = vi.spyOn(window.bitbutler.export, 'start').mockImplementation(() => undefined);
      fixture.detectChanges();
    });

    it('neither refreshes the list nor offers saved filters over the torrent list', () => {
      savedFilters.set([{ id: 'f1', name: 'Films', hashes: ['b'] }]);
      fixture.detectChanges();
      expect(maindata).not.toHaveBeenCalled();
      expect(component.filters()).toEqual([]);
    });

    it('has no save location fields and no popover in the form', () => {
      expect(el().querySelector('#destDir')).toBeNull();
      expect(el().querySelector('#filename')).toBeNull();
      expect(el().querySelector('bb-popover')).toBeNull();
    });

    it('shows how many torrents the Export button exports', () => {
      expect(el().querySelector('[data-testid="export-start"]')!.textContent).toContain('(2)');
    });

    it('asks where to save with the suggested name, then exports there', async () => {
      await component.startExport();

      expect(pick).toHaveBeenCalledWith(expect.stringMatching(/^my-box-\d{8}$/));
      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({ destDir: '/backups', filename: 'mine', hashes: ['a', 'b'] }),
      );
      expect(TestBed.inject(ExportService).startExport).toHaveBeenCalledWith(2);
    });

    it('does not export when the save dialog is cancelled', async () => {
      pick.mockResolvedValue(undefined);

      await component.startExport();

      expect(start).not.toHaveBeenCalled();
    });

    it('exports only the used categories or tags when their switch is on', async () => {
      component.exportForm.patchValue({ onlyUsedCategories: true });

      await component.startExport();

      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({ categoryScope: 'assigned', tagScope: 'all' }),
      );
    });

    it('retries to the place already chosen', async () => {
      await component.startExport();
      await component.retryExport();

      expect(pick).toHaveBeenCalledTimes(1);
      expect(start).toHaveBeenCalledTimes(2);
      expect(start.mock.calls[1][0]).toEqual(expect.objectContaining({ destDir: '/backups' }));
    });
  });

  describe('opened outside the torrent list', () => {
    const torrents = [
      { hash: 'a', category: '', tags: '' },
      { hash: 'b', category: '', tags: '' },
    ];

    beforeEach(() => {
      router.url = '/pages/settings/backup';
      (TestBed.inject(TorrentStoreService).torrents as ReturnType<typeof signal<any>>).set(
        torrents,
      );
      (TestBed.inject(SelectionStoreService).selected as ReturnType<typeof signal<any>>).set([
        torrents[0],
      ]);
      createFixture();
      fixture.detectChanges();
    });

    it('offers no filtered or selected scope, as neither can be seen from here', () => {
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelector('app-bb-radio-group')).toBeNull();
      expect(el.querySelector('[data-testid="export-all"]')).not.toBeNull();
    });

    it('exports every torrent even with a selection left in the list', async () => {
      vi.spyOn(window.bitbutler.export, 'pickSavePath').mockResolvedValue({
        destDir: '/d',
        filename: 'f',
      });
      const start = vi.spyOn(window.bitbutler.export, 'start').mockImplementation(() => undefined);

      await component.startExport();

      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({ scope: 'all', hashes: ['a', 'b'] }),
      );
    });

    const exportButton = () =>
      fixture.nativeElement.querySelector('[data-testid="export-start"]') as HTMLButtonElement;
    const open = async () => {
      serverStoreMock.currentServer.set({ id: 's1', name: 'Box' });
      createFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it('starts with the saved filter it was opened for', () => {
      savedFilters.set([
        { id: 'f1', name: 'Films', hashes: ['a'] },
        { id: 'f2', name: 'Shows', hashes: ['b'] },
      ]);
      createFixture();
      fixture.componentRef.setInput('savedFilterId', 'f2');
      fixture.detectChanges();
      expect(component.scope()).toBe('saved');
      expect(component.exportedTorrents().map(({ hash }) => hash)).toEqual(['b']);

      component['chooseFilter']('f1');
      expect(component.exportedTorrents().map(({ hash }) => hash)).toEqual(['a']);
    });

    it('asks the server for the current list before it can export', async () => {
      let answer!: (data: unknown) => void;
      maindata.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await open();
      expect(maindata).toHaveBeenCalledWith('s1', 0, { suppressErrors: true });
      expect(exportButton().disabled).toBe(true);

      answer({ full_update: true });
      await vi.waitFor(() => expect(applyMaindata).toHaveBeenCalledWith({ full_update: true }));
      fixture.detectChanges();
      expect(exportButton().disabled).toBe(false);
    });

    it('does not export an old list when the server does not answer', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      maindata.mockRejectedValue(new Error('offline'));
      await open();
      expect(
        fixture.nativeElement.querySelector('[data-testid="export-list-failed"]'),
      ).not.toBeNull();
      expect(exportButton().disabled).toBe(true);
    });

    it('exports the torrents of a saved filter, the first until another is chosen', async () => {
      savedFilters.set([
        { id: 'f1', name: 'Films', hashes: ['b'] },
        { id: 'f2', name: 'None', hashes: [] },
      ]);
      await open();
      const select = () =>
        fixture.nativeElement.querySelector('[data-testid="export-saved-filter"]');
      expect(select()).toBeNull();
      expect(exportButton().textContent).toContain('(2)');

      component.exportForm.patchValue({ scope: 'saved' });
      await fixture.whenStable();
      fixture.detectChanges();
      expect(select().textContent).toContain('Films (1)');

      vi.spyOn(window.bitbutler.export, 'pickSavePath').mockResolvedValue({
        destDir: '/d',
        filename: 'f',
      });
      const start = vi.spyOn(window.bitbutler.export, 'start').mockImplementation(() => undefined);
      await component.startExport();
      expect(start).toHaveBeenCalledWith(
        expect.objectContaining({ scope: 'filtered', hashes: ['b'] }),
      );

      component['chooseFilter']('f2');
      fixture.detectChanges();
      expect(exportButton().disabled).toBe(true);
    });
  });

  it.each(['idle', 'error', 'done'])(
    'puts Cancel first and the main action last in the footer (%s)',
    async (phase) => {
      (TestBed.inject(ExportService).exportPhase as ReturnType<typeof signal<string>>).set(phase);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
    },
  );

  describe('while the export runs', () => {
    const phase = () =>
      TestBed.inject(ExportService).exportPhase as ReturnType<typeof signal<string>>;
    const closeButton = () =>
      fixture.nativeElement.querySelector('.modal-header .btn-close') as HTMLButtonElement;

    it('cannot be closed, only cancelled', () => {
      phase().set('running');
      fixture.detectChanges();

      expect(component.isBusy()).toBe(true);
      expect(closeButton().disabled).toBe(true);
      component.close();
      expect(TestBed.inject(NgbActiveModal).dismiss).not.toHaveBeenCalled();
    });

    it('can be closed again once it is done', () => {
      phase().set('done');
      fixture.detectChanges();

      expect(component.isBusy()).toBe(false);
      expect(closeButton().disabled).toBe(false);
      component.close();
      expect(TestBed.inject(NgbActiveModal).dismiss).toHaveBeenCalled();
    });
  });
});
