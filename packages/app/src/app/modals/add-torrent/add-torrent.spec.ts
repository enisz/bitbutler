import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { TorrentDraft } from '@bitbutler/shared';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { of } from 'rxjs';
import { FileTreeChange } from '../../components/bb-file-tree/bb-file-tree';
import { DEFAULT_GENERAL_SETTINGS } from '../../models/general-settings.model';
import type { QbServerState } from '../../models/torrent.model';
import { AddTorrentSettingsService } from '../../services/add-torrent-settings.service';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfirmService } from '../../services/confirm.service';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { OpenFilesService } from '../../services/open-files.service';
import { QbService } from '../../services/qb.service';
import { ServerStateStoreService } from '../../services/server-state-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { TorrentAddQueueService } from '../../services/torrent-add-queue.service';
import { footerOrder } from '../../test-utils/footer-order';
import { AddTorrent } from './add-torrent';

const draftWithFiles: TorrentDraft = {
  source: 'manual',
  receivedAt: Date.now(),
  torrent: {
    name: 'test-torrent',
    totalSize: 100,
    files: [{ path: 'file1.txt', length: 100 }],
  },
};

describe('AddTorrent', () => {
  let component: AddTorrent;
  let fixture: ComponentFixture<AddTorrent>;
  let mockActiveModal: Partial<NgbActiveModal>;
  let mockOpenFilesService: any;
  let mockCommandBusService: any;
  const enqueueSpy = () =>
    (TestBed.inject(TorrentAddQueueService) as any).enqueue as ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };
    mockOpenFilesService = {
      pendingDrafts: signal([]),
      consumeCurrentDraft: vi.fn(),
    };
    mockCommandBusService = { emit: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [AddTorrent],
      providers: [
        { provide: NgbActiveModal, useValue: mockActiveModal },
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        { provide: OpenFilesService, useValue: mockOpenFilesService },
        { provide: CommandBusService, useValue: mockCommandBusService },
        {
          provide: AddTorrentSettingsService,
          useValue: {
            load: vi.fn().mockResolvedValue({}),
            save: vi.fn().mockResolvedValue(undefined),
          },
        },
        { provide: ConfirmService, useValue: { confirm: vi.fn().mockResolvedValue(true) } },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), danger: vi.fn() },
        },
        {
          provide: TorrentAddQueueService,
          useValue: { enqueue: vi.fn().mockResolvedValue({ jobId: 'job-1' }) },
        },
        {
          provide: GeneralSettingsService,
          useValue: {
            load: vi.fn().mockResolvedValue({ behavior: { deleteTorrentFile: false } }),
            asObservable: vi.fn().mockReturnValue(of(DEFAULT_GENERAL_SETTINGS)),
          },
        },
        {
          provide: QbService,
          useValue: {
            app: {
              preferences: vi.fn().mockResolvedValue({ save_path: '/downloads' }),
            },
            sync: {
              maindata: vi.fn().mockResolvedValue({ server_state: {} }),
            },
            torrents: {
              files: vi.fn().mockResolvedValue([]),
              renameFile: vi.fn(),
              renameFolder: vi.fn(),
              filePrio: vi.fn(),
              setShareLimits: vi.fn().mockResolvedValue(undefined),
              categories: vi.fn().mockResolvedValue({}),
              createCategory: vi.fn().mockResolvedValue(undefined),
              tags: vi.fn().mockResolvedValue([]),
              createTags: vi.fn().mockResolvedValue(undefined),
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AddTorrent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should start with isSubmitting = false', () => {
    expect(component.isSubmitting()).toBe(false);
  });

  it('should start with showTree = false', () => {
    expect(component.showTree()).toBe(false);
  });

  // The polling keeps the free space up to date; the modal reads it instead of asking the server.
  describe('freeSpace', () => {
    const state = (fields: Record<string, unknown>) => fields as unknown as QbServerState;

    it('shows the free space the polling already has, without a request', () => {
      TestBed.inject(ServerStateStoreService).state.set(state({ free_space_on_disk: 4096 }));
      expect(component.freeSpace()).toBe(4096);
      expect(TestBed.inject(QbService).sync.maindata).not.toHaveBeenCalled();
    });

    it('follows the polling when the free space changes', () => {
      const store = TestBed.inject(ServerStateStoreService);
      store.state.set(state({ free_space_on_disk: 4096 }));
      store.merge(state({ free_space_on_disk: 2048 }));
      expect(component.freeSpace()).toBe(2048);
    });

    it('is 0 while no server state is known', () => {
      TestBed.inject(ServerStateStoreService).state.set(null);
      expect(component.freeSpace()).toBe(0);
    });
  });

  describe('leaving for another view', () => {
    it('has nothing unsaved when it was just opened', () => {
      expect(component.hasUnsavedChanges()).toBe(false);
    });

    it('counts a loaded file as unsaved, and drops the waiting ones on leaving', () => {
      mockOpenFilesService.pendingDrafts.set([
        { draft: draftWithFiles, selected: { name: 'a.torrent', path: 'a.torrent' } },
      ]);
      expect(component.hasUnsavedChanges()).toBe(true);

      component.onLeave();
      expect(mockOpenFilesService.pendingDrafts()).toEqual([]);
    });

    it('keeps a file that waits for the link dialog to close', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      const waiting = [
        { draft: draftWithFiles, selected: { name: 'a.torrent', path: 'a.torrent' } },
      ];
      mockOpenFilesService.pendingDrafts.set(waiting);
      expect(component.hasUnsavedChanges()).toBe(false);

      component.onLeave();
      expect(mockOpenFilesService.pendingDrafts()).toEqual(waiting);
    });

    it('counts an edited field as unsaved', () => {
      component.addForm.controls.linkGroup.controls.magnetLinks.markAsDirty();
      expect(component.hasUnsavedChanges()).toBe(true);
    });
  });

  describe('canSubmit', () => {
    it('should return false when no torrent file is selected', () => {
      expect(component.canSubmit()).toBe(false);
    });

    it('should return false while submitting', () => {
      component.isSubmitting.set(true);
      expect(component.canSubmit()).toBe(false);
    });

    it('should return true in link mode with magnet links and an empty rename', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.magnetLinks.setValue(
        'magnet:?xt=urn:btih:abcdef',
      );

      expect(component.canSubmit()).toBe(true);
    });

    it('should return true in file mode when a torrent file is selected and fileGroup is valid', () => {
      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });

      expect(component.canSubmit()).toBe(true);
    });
  });

  describe('rename validator (via form)', () => {
    it('should be invalid when rename contains a forward slash', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('folder/name');
      expect(component.addForm.controls.fileGroup.controls.rename.errors).toHaveProperty('pattern');
    });

    it('should be invalid when rename contains a backslash', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('folder\\name');
      expect(component.addForm.controls.fileGroup.controls.rename.errors).toHaveProperty('pattern');
    });

    it('should be invalid when rename contains other reserved characters', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('bad<name>');
      expect(component.addForm.controls.fileGroup.controls.rename.errors).toHaveProperty('pattern');
    });

    it('should be valid when rename contains no invalid characters', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('valid-name');
      expect(component.addForm.controls.fileGroup.controls.rename.errors).toBeNull();
    });

    it('should be valid when fileGroup rename is left empty', () => {
      expect(component.addForm.controls.fileGroup.controls.rename.value).toBeNull();
      expect(component.addForm.controls.fileGroup.controls.rename.errors).toBeNull();
    });

    it('should be valid when linkGroup rename is left empty', () => {
      expect(component.addForm.controls.linkGroup.controls.rename.value).toBeNull();
      expect(component.addForm.controls.linkGroup.controls.rename.errors).toBeNull();
    });
  });

  describe('tabIssues / hasActiveWarnings', () => {
    it('should report no general tab issue by default', () => {
      expect(component.tabIssues().general).toBeUndefined();
      expect(component.hasActiveWarnings()).toBe(false);
    });

    it('should clear the general tab issue once rename is set to a valid value', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('valid-name');

      expect(component.tabIssues().general).toBeUndefined();
      expect(component.hasActiveWarnings()).toBe(false);
    });

    it('should report an invalid-fields issue on the general tab for invalid characters', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('bad<name>');

      expect(component.tabIssues().general).toBe(
        'components.add-torrent.tab.general.issue.invalid-fields',
      );
    });

    it('should report an invalid-fields issue on the general tab for invalid characters in link mode', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.rename.setValue('bad<name>');

      expect(component.tabIssues().general).toBe(
        'components.add-torrent.tab.general.issue.invalid-fields',
      );
    });

    it('should report a noServerSelected issue on the general tab', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('valid-name');
      component.addForm.setErrors({ noServerSelected: true });

      expect(component.tabIssues().general).toBe(
        'components.add-torrent.feedback.no-server-selected',
      );
    });

    it('should report an addFailed issue on the general tab', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('valid-name');
      component.addForm.setErrors({ addFailed: true });

      expect(component.tabIssues().general).toBe('components.add-torrent.feedback.add-failed');
    });
  });

  describe('filesTabDisabled / filesTabDisabledReason', () => {
    it('should be disabled with a no-files reason by default', () => {
      expect(component.filesTabDisabledReason()).toBe(
        'components.add-torrent.tab.files.disabled.no-files',
      );
      expect(component.filesTabDisabled()).toBe(true);
    });

    it('should be disabled with a link-mode reason when input mode is link', () => {
      fixture.componentRef.setInput('inputMode', 'link');

      expect(component.filesTabDisabledReason()).toBe(
        'components.add-torrent.tab.files.disabled.link-mode',
      );
      expect(component.filesTabDisabled()).toBe(true);
    });

    it('should be enabled when a draft with files is loaded and the tree is shown', () => {
      component.manualDraft.set(draftWithFiles);
      component.showTree.set(true);

      expect(component.filesTabDisabledReason()).toBeNull();
      expect(component.filesTabDisabled()).toBe(false);
    });
  });

  describe('selectTab / activeTabId', () => {
    it('should default to the general tab', () => {
      expect(component.activeTabId()).toBe('general');
    });

    it('should switch tabs via selectTab', () => {
      component.selectTab('limits');
      expect(component.activeTabId()).toBe('limits');
    });

    it('should switch away from the files tab once it becomes disabled', () => {
      component.manualDraft.set(draftWithFiles);
      component.showTree.set(true);
      fixture.detectChanges();

      component.selectTab('files');
      fixture.detectChanges();
      expect(component.activeTabId()).toBe('files');

      fixture.componentRef.setInput('inputMode', 'link');
      fixture.detectChanges();

      expect(component.activeTabId()).toBe('general');
    });
  });

  describe('handleCancel', () => {
    it('should dismiss the modal when no pending drafts', () => {
      mockOpenFilesService.pendingDrafts.set([]);
      component.handleCancel();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });

    it('should consume the current draft when queue is non-empty', () => {
      mockOpenFilesService.pendingDrafts.set([{ draft: {}, selected: {} } as any]);
      component.handleCancel();
      expect(mockOpenFilesService.consumeCurrentDraft).toHaveBeenCalled();
    });
  });

  describe('onTreeChanged', () => {
    it('should store the latest file tree state', () => {
      const event: FileTreeChange = {
        files: [{ path: 'file1.txt', length: 100, priority: 0 }],
        renames: [{ oldPath: 'old.txt', newPath: 'new.txt' }],
      };

      component.onTreeChanged(event);

      expect((component as any).savedFileState).toEqual(event);
    });
  });

  describe('ngOnInit savepath behaviour', () => {
    it('should leave savepath null when AddTorrentSettings returns no savepath', async () => {
      const addTorrentSettings = TestBed.inject(AddTorrentSettingsService) as any;
      addTorrentSettings.load.mockResolvedValue({});

      await component.ngOnInit();

      expect(component.addForm.controls.savepath.value).toBeNull();
    });

    it('should patch form controls from saved AddTorrentSettings', async () => {
      const addTorrentSettings = TestBed.inject(AddTorrentSettingsService) as any;
      addTorrentSettings.load.mockResolvedValue({
        savepath: '/downloads/movies',
        paused: true,
        category: 'movies',
        root_folder: 'true',
        skip_checking: true,
      });

      await component.ngOnInit();

      expect(component.addForm.controls.savepath.value).toBe('/downloads/movies');
      expect(component.addForm.controls.paused.value).toBe(true);
      expect(component.addForm.controls.category.value).toBe('movies');
      expect(component.addForm.controls.root_folder.value).toBe('true');
      expect(component.addForm.controls.skip_checking.value).toBe(true);
    });

    it('should convert a comma-separated tags string into an array', async () => {
      const addTorrentSettings = TestBed.inject(AddTorrentSettingsService) as any;
      addTorrentSettings.load.mockResolvedValue({ tags: 'movies, 4k, favorites' });

      await component.ngOnInit();

      expect(component.addForm.controls.tags.value).toEqual(['movies', '4k', 'favorites']);
    });

    it('should not overwrite a dirty control with a saved setting', async () => {
      const addTorrentSettings = TestBed.inject(AddTorrentSettingsService) as any;
      addTorrentSettings.load.mockResolvedValue({ savepath: '/downloads/movies' });

      component.addForm.controls.savepath.setValue('/custom/path');
      component.addForm.controls.savepath.markAsDirty();

      await component.ngOnInit();

      expect(component.addForm.controls.savepath.value).toBe('/custom/path');
    });
  });

  describe('buildPostAddFields', () => {
    const build = (shareLimits: any = null) => (component as any).buildPostAddFields(shareLimits);

    it('should return empty renames and priorities when there is no saved file state', () => {
      expect(build()).toEqual({ renames: [], priorities: [], shareLimits: undefined });
    });

    it('should include renames and non-default file priorities from the saved file state', () => {
      (component as any).savedFileState = {
        renames: [{ oldPath: 'old.txt', newPath: 'new.txt' }],
        files: [
          { path: 'file.mkv', length: 100, priority: 7 },
          { path: 'subtitle.srt', length: 10, priority: 0 },
          { path: 'readme.txt', length: 5, priority: 1 },
        ],
      } as FileTreeChange;

      expect(build()).toEqual({
        renames: [{ oldPath: 'old.txt', newPath: 'new.txt' }],
        priorities: [
          { path: 'file.mkv', priority: 7 },
          { path: 'subtitle.srt', priority: 0 },
        ],
        shareLimits: undefined,
      });
    });

    it('should not include shareLimits when the inactive limit is unset (-2)', () => {
      expect(
        build({ ratioLimit: 2, seedingTimeLimit: 120, inactiveSeedingTimeLimit: -2 }).shareLimits,
      ).toBeUndefined();
    });

    it('should include shareLimits when an inactive limit is set', () => {
      expect(
        build({ ratioLimit: 2, seedingTimeLimit: 120, inactiveSeedingTimeLimit: 60 }).shareLimits,
      ).toEqual({ ratioLimit: 2, seedingTimeLimit: 120, inactiveSeedingTimeLimit: 60 });
    });
  });

  it('ignores Escape while another dialog is on top', () => {
    const top = document.body.appendChild(document.createElement('ngb-modal-window'));
    const escape = () =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    escape();
    expect(mockActiveModal.dismiss).not.toHaveBeenCalled();
    top.remove();
    escape();
    expect(mockActiveModal.dismiss).toHaveBeenCalledOnce();
  });

  it('fills in the links it was opened with, one per line', async () => {
    fixture.componentRef.setInput('inputMode', 'link');
    fixture.componentRef.setInput('links', ['magnet:?a', 'magnet:?b']);
    await component.ngOnInit();
    expect(component.addForm.controls.linkGroup.controls.magnetLinks.value).toBe(
      'magnet:?a\nmagnet:?b',
    );
    expect(component.canSubmit()).toBe(true);
  });

  describe('handleSubmit category creation', () => {
    let mockQbService: any;
    let torrentsAddSpy: any;

    beforeEach(() => {
      mockQbService = TestBed.inject(QbService) as any;
      torrentsAddSpy = enqueueSpy().mockClear();
      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');
    });

    // qBittorrent creates a category it does not know when the torrent is added with it, so a
    // cancelled or failed add never leaves an empty category behind.
    it('sends a typed category with the torrent without creating it first', async () => {
      component.addForm.controls.category.setValue('new-category');

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(mockQbService.torrents.createCategory).not.toHaveBeenCalled();
      expect(torrentsAddSpy).toHaveBeenCalled();
      expect(JSON.stringify(torrentsAddSpy.mock.calls[0])).toContain('"category":"new-category"');
    });
  });

  describe('handleSubmit', () => {
    it('should set noServerSelected and not submit when no server is selected', async () => {
      const serverStoreService = TestBed.inject(ServerStoreService) as any;
      serverStoreService.currentServerId.set(null);

      const torrentsAddSpy = enqueueSpy().mockClear();

      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.magnetLinks.setValue('magnet:?xt=urn:btih:abc');
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(component.addForm.errors).toEqual({ noServerSelected: true });
      expect(torrentsAddSpy).not.toHaveBeenCalled();
    });

    it('should ignore a second concurrent submit before the first has set isSubmitting (double-click race)', async () => {
      const torrentsAddSpy = enqueueSpy().mockClear();
      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');

      const event = { preventDefault: () => {} } as unknown as SubmitEvent;
      const first = component.handleSubmit(event);
      const second = component.handleSubmit(event);

      await Promise.all([first, second]);

      expect(torrentsAddSpy).toHaveBeenCalledTimes(1);
    });

    it('should add via link mode, save settings, and close the modal on success', async () => {
      const torrentsAddSpy = enqueueSpy().mockClear();
      const addTorrentSettingsService = TestBed.inject(AddTorrentSettingsService) as any;

      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.magnetLinks.setValue('magnet:?xt=urn:btih:abc');
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(torrentsAddSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          serverId: 'server-1',
          add: expect.objectContaining({ urls: ['magnet:?xt=urn:btih:abc'], torrents: [] }),
        }),
      );
      expect(addTorrentSettingsService.save).toHaveBeenCalled();
      expect(mockActiveModal.close).toHaveBeenCalledWith(true);
    });

    it('link mode enqueues one job per link', async () => {
      const torrentsAddSpy = enqueueSpy().mockClear();
      const hash = 'ABCDEF0123456789ABCDEF0123456789ABCDEF01';
      const magnet = `magnet:?xt=urn:btih:${hash}&dn=Alpha`;
      const url = 'https://example.com/b.torrent';

      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.magnetLinks.setValue(`${magnet}\n${url}`);
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(torrentsAddSpy).toHaveBeenCalledTimes(2);
      const [first, second] = torrentsAddSpy.mock.calls.map(([payload]) => payload);
      expect(first.add.urls).toEqual([magnet]);
      expect(first.infoHash).toBe(hash.toLowerCase());
      expect(first.displayName).toBe('Alpha');
      expect(second.add.urls).toEqual([url]);
      expect(second.add.options).toEqual(first.add.options);
      expect(second).not.toHaveProperty('infoHash');
      expect(second).not.toHaveProperty('displayName');
    });

    it('should enqueue the file add with the draft hash and source path, and consume the draft', async () => {
      const generalSettingsService = TestBed.inject(GeneralSettingsService) as any;
      generalSettingsService.load.mockResolvedValue({ behavior: { deleteTorrentFile: true } });

      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.manualDraft.set({
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/test.torrent',
        torrent: {
          name: 'test-torrent',
          totalSize: 100,
          infoHashV1: 'ABC123',
          files: [],
          trackers: ['udp://a.example:1'],
          isPrivate: true,
        },
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(enqueueSpy()).toHaveBeenCalledWith(
        expect.objectContaining({
          serverId: 'server-1',
          add: expect.objectContaining({
            torrents: [{ name: 'test.torrent', path: '/tmp/test.torrent' }],
          }),
          displayName: 'test-torrent',
          infoHash: 'abc123',
          originalPath: '/tmp/test.torrent',
          deleteOriginalOnSuccess: true,
          deleteOriginalOnDuplicate: true,
          trackers: ['udp://a.example:1'],
          isPrivate: true,
        }),
      );
      expect(mockOpenFilesService.consumeCurrentDraft).toHaveBeenCalled();
    });

    it('should block another file submit until the next draft is loaded after consuming the current one', async () => {
      const torrentsAddSpy = enqueueSpy().mockClear();
      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');
      const event = { preventDefault: () => {} } as unknown as SubmitEvent;

      await component.handleSubmit(event);
      expect(component.isSubmitting()).toBe(false);
      expect(component.canSubmit()).toBe(false);

      await component.handleSubmit(event);

      expect(torrentsAddSpy).toHaveBeenCalledTimes(1);
    });

    it('should not ask main to delete the source file when deleteTorrentFile is disabled', async () => {
      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.manualDraft.set({
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/test.torrent',
        torrent: { name: 'test-torrent', totalSize: 100, files: [] },
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(enqueueSpy()).toHaveBeenCalledWith(
        expect.objectContaining({ deleteOriginalOnSuccess: false }),
      );
      expect(mockOpenFilesService.consumeCurrentDraft).toHaveBeenCalled();
    });

    it('should set addFailed and keep the draft when enqueueing throws', async () => {
      enqueueSpy().mockClear().mockRejectedValueOnce(new Error('ipc down'));
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      (component as any).selectedTorrentFile.set({
        name: 'test.torrent',
        path: '/tmp/test.torrent',
      });
      component.addForm.controls.fileGroup.controls.rename.setValue('test-torrent');
      fixture.detectChanges();

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(component.addForm.errors).toEqual({ addFailed: true });
      expect(mockOpenFilesService.consumeCurrentDraft).not.toHaveBeenCalled();
      expect(component.isSubmitting()).toBe(false);
    });
  });

  describe('eager rename validation', () => {
    it('should not mark fileGroup rename as touched on init when it is empty (valid)', () => {
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.rename.touched).toBe(false);
    });

    it('should mark fileGroup rename as touched once it becomes pattern-invalid', () => {
      component.addForm.controls.fileGroup.controls.rename.setValue('bad<name>');
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.rename.touched).toBe(true);
    });

    it('should mark linkGroup rename as touched once it becomes pattern-invalid in link mode', () => {
      fixture.componentRef.setInput('inputMode', 'link');
      component.addForm.controls.linkGroup.controls.rename.setValue('bad<name>');
      fixture.detectChanges();

      expect(component.addForm.controls.linkGroup.controls.rename.touched).toBe(true);
    });
  });

  // A .torrent opened from the system while links or a folder are being added waits for its turn.
  describe('a file waiting in link or folder mode', () => {
    const waiting = {
      draft: {
        source: 'manual',
        receivedAt: 1,
        originalPath: '/tmp/movie.torrent',
      } as TorrentDraft,
      selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' },
    };

    it.each(['link', 'folder'] as const)('is left alone in %s mode', (mode) => {
      fixture.componentRef.setInput('inputMode', mode);
      mockOpenFilesService.pendingDrafts.set([waiting]);
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.file.value).toBe('');
      expect(component.initialQueueCount()).toBe(0);
    });

    it.each(['link', 'folder'] as const)('is not consumed by Cancel in %s mode', (mode) => {
      fixture.componentRef.setInput('inputMode', mode);
      mockOpenFilesService.pendingDrafts.set([waiting]);

      component.handleCancel();

      expect(mockOpenFilesService.consumeCurrentDraft).not.toHaveBeenCalled();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });
  });

  describe('loading pending drafts', () => {
    it('should populate fileGroup.file, suggest a rename, and show the tree for a pending draft with files', () => {
      const draft: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/movie.torrent',
        torrent: {
          name: 'Movie Name',
          totalSize: 100,
          infoHashV1: 'abc123',
          files: [{ path: 'file1.txt', length: 100 }],
        },
      };

      mockOpenFilesService.pendingDrafts.set([
        { draft, selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' } },
      ]);
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.file.value).toBe('movie.torrent');
      expect(component.addForm.controls.fileGroup.controls.rename.value).toBe('Movie Name');
      expect(component.showTree()).toBe(true);
      expect(component.initialQueueCount()).toBe(1);
    });

    it('should suggest a rename from originalName stripped of .torrent when there is no torrent metadata', () => {
      const draft: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/movie.torrent',
        originalName: 'My Movie.torrent',
      };

      mockOpenFilesService.pendingDrafts.set([
        { draft, selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' } },
      ]);
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.rename.value).toBe('My Movie');
      expect(component.showTree()).toBe(false);
    });

    it('should track the queue size and close the modal once all pending drafts are consumed', () => {
      const draft1: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/a.torrent',
        torrent: { name: 'A', totalSize: 100, files: [] },
      };
      const draft2: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/b.torrent',
        torrent: { name: 'B', totalSize: 100, files: [] },
      };

      mockOpenFilesService.pendingDrafts.set([
        { draft: draft1, selected: { name: 'a.torrent', path: '/tmp/a.torrent' } },
        { draft: draft2, selected: { name: 'b.torrent', path: '/tmp/b.torrent' } },
      ]);
      fixture.detectChanges();

      expect(component.initialQueueCount()).toBe(2);

      mockOpenFilesService.pendingDrafts.set([]);
      fixture.detectChanges();

      expect(mockActiveModal.close).toHaveBeenCalledWith(true);
    });

    it('should count the files that leave or join the queue while the dialog is open', () => {
      const file = (name: string) => ({
        draft: {
          source: 'manual',
          receivedAt: 1,
          originalPath: `/tmp/${name}.torrent`,
        } as TorrentDraft,
        selected: { name: `${name}.torrent`, path: `/tmp/${name}.torrent` },
      });
      const [a, b, c] = ['a', 'b', 'c'].map(file);
      const counterFor = (queue: (typeof a)[]) => {
        mockOpenFilesService.pendingDrafts.set(queue);
        fixture.detectChanges();
        return `${component.currentDraftNumber()}/${component.initialQueueCount()}`;
      };

      expect(counterFor([a, b])).toBe('1/2');
      // b turned out to be on the server already
      expect(counterFor([a])).toBe('1/1');
      expect(counterFor([a, b])).toBe('1/2');
      // a was added, then c was opened
      expect(counterFor([b])).toBe('2/2');
      expect(counterFor([b, c])).toBe('2/3');
      expect(mockActiveModal.close).not.toHaveBeenCalled();
    });

    it('should not reset a dirty rename when the same pending draft is re-evaluated', () => {
      const draft: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        originalPath: '/tmp/movie.torrent',
        torrent: { name: 'Movie Name', totalSize: 100, infoHashV1: 'abc123', files: [] },
      };

      mockOpenFilesService.pendingDrafts.set([
        { draft, selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' } },
      ]);
      fixture.detectChanges();

      component.addForm.controls.fileGroup.controls.rename.setValue('custom-name');

      mockOpenFilesService.pendingDrafts.set([
        { draft, selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' } },
      ]);
      fixture.detectChanges();

      expect(component.addForm.controls.fileGroup.controls.rename.value).toBe('custom-name');
    });
  });

  describe('handleFileSelected', () => {
    it('should do nothing when no file is selected', async () => {
      const parseSpy = vi.spyOn(window.bitbutler.torrent, 'parse').mockClear();

      const event = { target: { files: [], value: '' } } as unknown as Event;
      await component.handleFileSelected(event);

      expect(parseSpy).not.toHaveBeenCalled();
    });

    it('should parse a selected file by path and set it as the pending draft', async () => {
      const file = new File(['dummy'], 'movie.torrent');
      (file as any).path = '/tmp/movie.torrent';

      const draft: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        torrent: { name: 'movie', totalSize: 100, files: [] },
      };
      const parseSpy = vi
        .spyOn(window.bitbutler.torrent, 'parse')
        .mockClear()
        .mockResolvedValue(draft);

      const event = { target: { files: [file], value: 'movie.torrent' } } as unknown as Event;
      await component.handleFileSelected(event);

      expect(parseSpy).toHaveBeenCalledWith({ source: 'manual', path: '/tmp/movie.torrent' });
      expect(mockOpenFilesService.pendingDrafts()).toEqual([
        { draft, selected: { name: 'movie.torrent', path: '/tmp/movie.torrent' } },
      ]);
      expect((event.target as HTMLInputElement).value).toBe('');
    });

    it('should parse a selected file by bytes when the File has no path property', async () => {
      const file = new File([new Uint8Array([1, 2, 3])], 'movie.torrent');

      const draft: TorrentDraft = {
        source: 'manual',
        receivedAt: Date.now(),
        torrent: { name: 'movie', totalSize: 100, files: [] },
      };
      const parseSpy = vi
        .spyOn(window.bitbutler.torrent, 'parse')
        .mockClear()
        .mockResolvedValue(draft);

      const event = { target: { files: [file], value: 'movie.torrent' } } as unknown as Event;
      await component.handleFileSelected(event);

      expect(parseSpy).toHaveBeenCalledWith({
        source: 'manual',
        originalName: 'movie.torrent',
        bytes: [1, 2, 3],
      });
      expect(mockOpenFilesService.pendingDrafts()).toEqual([
        { draft, selected: { name: 'movie.torrent', bytes: [1, 2, 3] } },
      ]);
    });

    it('should log an error and reset the input when parsing fails', async () => {
      const file = new File(['dummy'], 'movie.torrent');
      (file as any).path = '/tmp/movie.torrent';

      vi.spyOn(window.bitbutler.torrent, 'parse')
        .mockClear()
        .mockRejectedValue(new Error('parse failed'));
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const event = { target: { files: [file], value: 'movie.torrent' } } as unknown as Event;
      await component.handleFileSelected(event);

      expect(consoleErrorSpy).toHaveBeenCalled();
      expect(mockOpenFilesService.pendingDrafts()).toEqual([]);
      expect((event.target as HTMLInputElement).value).toBe('');
    });
  });

  describe('folder mode', () => {
    function stubSelectedFolderEntries(entries: any[]) {
      (component as any).generalTab = () => ({
        getSelectedFolderEntries: () => entries,
      });
    }

    it('canSubmit should be false in folder mode with no folder path and no selected rows', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      expect(component.canSubmit()).toBe(false);
    });

    it('canSubmit should be true once the folder path is set and at least one row is selected', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      (component.addForm as any).controls.folderGroup.controls.folder.setValue('/downloads');
      stubSelectedFolderEntries([{ path: '/downloads/a.torrent', name: 'a' }]);

      expect(component.canSubmit()).toBe(true);
    });

    it('filesTabDisabledReason should report the folder-mode reason', () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      expect(component.filesTabDisabledReason()).toBe(
        'components.add-torrent.tab.files.disabled.folder-mode',
      );
    });

    it('handleSubmit should enqueue every selected row, save settings, and close the modal', async () => {
      const addTorrentSettingsService = TestBed.inject(AddTorrentSettingsService) as any;

      fixture.componentRef.setInput('inputMode', 'folder');
      (component.addForm as any).controls.folderGroup.controls.folder.setValue('/downloads');
      stubSelectedFolderEntries([
        { path: '/downloads/a.torrent', name: 'A' },
        { path: '/downloads/b.torrent', name: 'B' },
      ]);

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(enqueueSpy()).toHaveBeenCalledTimes(2);
      expect(enqueueSpy()).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          serverId: 'server-1',
          add: expect.objectContaining({
            torrents: [{ path: '/downloads/a.torrent', name: 'A' }],
            options: expect.objectContaining({ rename: 'A' }),
          }),
          displayName: 'A',
          originalPath: '/downloads/a.torrent',
          deleteOriginalOnSuccess: false,
        }),
      );
      expect(enqueueSpy()).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          add: expect.objectContaining({
            torrents: [{ path: '/downloads/b.torrent', name: 'B' }],
          }),
          displayName: 'B',
        }),
      );
      expect(enqueueSpy().mock.calls[0][0].deleteOriginalOnDuplicate).toBeUndefined();
      expect(addTorrentSettingsService.save).toHaveBeenCalledWith(
        expect.objectContaining({ folder: '/downloads' }),
      );
      expect(mockActiveModal.close).toHaveBeenCalledWith(true);
    });

    it('folder mode passes the hash of each entry', async () => {
      fixture.componentRef.setInput('inputMode', 'folder');
      (component.addForm as any).controls.folderGroup.controls.folder.setValue('/downloads');
      stubSelectedFolderEntries([
        { path: '/downloads/a.torrent', name: 'A', hash: 'abc' },
        { path: '/downloads/b.torrent', name: 'B', hash: null },
      ]);

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(enqueueSpy().mock.calls[0][0].infoHash).toBe('abc');
      expect(enqueueSpy().mock.calls[1][0].infoHash).toBeUndefined();
    });

    it('handleSubmit should ask main to delete each added file when deleteTorrentFile is enabled', async () => {
      const generalSettingsService = TestBed.inject(GeneralSettingsService) as any;
      generalSettingsService.load.mockResolvedValue({ behavior: { deleteTorrentFile: true } });

      fixture.componentRef.setInput('inputMode', 'folder');
      (component.addForm as any).controls.folderGroup.controls.folder.setValue('/downloads');
      stubSelectedFolderEntries([{ path: '/downloads/a.torrent', name: 'A' }]);

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(enqueueSpy()).toHaveBeenCalledWith(
        expect.objectContaining({
          originalPath: '/downloads/a.torrent',
          deleteOriginalOnSuccess: true,
        }),
      );
    });

    it('handleSubmit should set addFailed and keep the modal open when enqueueing throws', async () => {
      enqueueSpy().mockClear().mockRejectedValueOnce(new Error('ipc down'));
      vi.spyOn(console, 'error').mockImplementation(() => {});

      fixture.componentRef.setInput('inputMode', 'folder');
      (component.addForm as any).controls.folderGroup.controls.folder.setValue('/downloads');
      stubSelectedFolderEntries([{ path: '/downloads/a.torrent', name: 'A' }]);

      await component.handleSubmit({ preventDefault: () => {} } as unknown as SubmitEvent);

      expect(component.addForm.errors).toEqual({ addFailed: true });
      expect(mockActiveModal.close).not.toHaveBeenCalled();
    });
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
