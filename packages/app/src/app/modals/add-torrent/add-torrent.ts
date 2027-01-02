import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SelectedTorrentInput, TorrentAddJobPayload, TorrentDraft } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCircleInfo,
  faCircleQuestion,
  faPlus,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { merge, scan } from 'rxjs';
import { INVALID_FILENAME_CHARS } from '../../app.const';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { FileTreeChange, FileTreeStats } from '../../components/bb-file-tree/bb-file-tree';
import { ShareLimitValue } from '../../components/share-limit/share-limit';
import { TransferLimitValue } from '../../components/transfer-limit/transfer-limit';
import { BbTooltip } from '../../directives/bb-tooltip';
import {
  AddTorrentFormGroup,
  AddTorrentMode,
  AddTorrentSettings,
  RootFolderMode,
} from '../../models/add-torrent.model';
import { AddTorrentSettingsService } from '../../services/add-torrent-settings.service';
import { CommandBusService } from '../../services/command-bus.service';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { OpenFilesService, PendingAddTorrent } from '../../services/open-files.service';
import { ServerStateStoreService } from '../../services/server-state-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { TorrentAddQueueService } from '../../services/torrent-add-queue.service';
import { parseMagnet } from '../../utils/magnet';
import { isBehindDialog } from '../../utils/top-dialog';
import { AddTorrentFiles } from './files/files';
import { AddTorrentGeneral } from './general/general';
import { AddTorrentLimits } from './limits/limits';
import { AddTorrentOptions } from './options/options';

export type AddTorrentTabId = 'general' | 'options' | 'limits' | 'files';

interface AddTorrentTab {
  id: AddTorrentTabId;
  label: string;
}

@Component({
  selector: 'app-add-torrent',
  imports: [
    ReactiveFormsModule,
    FontAwesomeModule,
    BbTooltip,
    TranslatePipe,
    AddTorrentFiles,
    AddTorrentGeneral,
    AddTorrentLimits,
    AddTorrentOptions,
    BbBtnContent,
  ],
  templateUrl: './add-torrent.html',
  styleUrl: './add-torrent.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddTorrent implements OnInit {
  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: Event): void {
    // ng-select calls preventDefault() on this same event when Escape closes its own dropdown;
    // since this listener only runs after the event has bubbled past the target, that flag is
    // already set by the time we see it - so a dropdown-close never also cancels the modal.
    if (event.defaultPrevented) return;
    // Another dialog is open on top of this one: the key is for that.
    if (isBehindDialog(this.element)) return;
    this.handleCancel();
  }
  public readonly activeModal = inject(NgbActiveModal);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly serverStoreService = inject(ServerStoreService);
  private readonly addTorrentSettings = inject(AddTorrentSettingsService);
  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly serverStateStore = inject(ServerStateStoreService);
  private readonly openFilesService = inject(OpenFilesService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly translateService = inject(TranslateService);
  private readonly toastService = inject(ToastService);
  private readonly torrentAddQueueService = inject(TorrentAddQueueService);

  private readonly generalTab = viewChild(AddTorrentGeneral);

  public pending = this.openFilesService.pendingDrafts;
  public queueCount = computed(() => this.pending().length);
  public currentDraftNumber = computed(() => this.initialQueueCount() - this.queueCount() + 1);

  public manualDraft = signal<TorrentDraft | null>(null);
  /** Set by the command that opens the dialog; it does not change while the dialog is open. */
  public readonly inputMode = input<AddTorrentMode>('file');
  /** Links from another app to start with. */
  public readonly links = input<string[]>([]);
  public showTree = signal(false);
  public fileStats = signal<FileTreeStats | null>(null);
  /** From the polling, which keeps it up to date; 0 (shown as '-') until the first poll. */
  public readonly freeSpace = computed(() =>
    Number(this.serverStateStore.state()?.free_space_on_disk ?? 0),
  );
  private savedFileState: FileTreeChange | null = null;

  private selectedTorrentFile = signal<SelectedTorrentInput | null>(null);
  /** The files of this dialog: the ones that had their turn and the ones in the queue. */
  public initialQueueCount = signal(0);
  private processedCount = 0;
  private currentDraft: TorrentDraft | null = null;
  public isSubmitting = signal(false);
  private loadedDraftIdentifier = signal<string | null>(null);

  public icons = {
    faTriangleExclamation,
    faCircleQuestion,
    faCircleInfo,
    faPlus,
    faXmark,
  };

  public activeTabId = signal<AddTorrentTabId>('general');

  public tabs: AddTorrentTab[] = [
    { id: 'general', label: 'components.add-torrent.tab.general.title' },
    { id: 'options', label: 'components.add-torrent.tab.options.title' },
    { id: 'limits', label: 'components.add-torrent.tab.limits.title' },
    { id: 'files', label: 'components.add-torrent.tab.files.title' },
  ];

  public addForm: AddTorrentFormGroup = new FormGroup({
    fileGroup: new FormGroup({
      file: new FormControl<string>('', { nonNullable: true }),
      rename: new FormControl<string | null>(null, [Validators.pattern(INVALID_FILENAME_CHARS)]),
    }),
    linkGroup: new FormGroup({
      magnetLinks: new FormControl<string>('', { nonNullable: true }),
      rename: new FormControl<string | null>(null, [Validators.pattern(INVALID_FILENAME_CHARS)]),
    }),
    folderGroup: new FormGroup({
      folder: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
      recursive: new FormControl<boolean>(false, { nonNullable: true }),
    }),
    savepath: new FormControl<string | null>(null),
    paused: new FormControl<boolean>(false, { nonNullable: true }),
    category: new FormControl<string | null>(null),
    root_folder: new FormControl<RootFolderMode>('unset', { nonNullable: true }),
    tags: new FormControl<string[] | null>(null),
    skip_checking: new FormControl<boolean>(false, { nonNullable: true }),
    sequentialDownload: new FormControl<boolean>(false, { nonNullable: true }),
    firstLastPiecePrio: new FormControl<boolean>(false, { nonNullable: true }),
    transferRateLimits: new FormControl<TransferLimitValue | null>(null),
    shareLimits: new FormControl<ShareLimitValue | null>(null),
    autoTMM: new FormControl<boolean>(false, { nonNullable: true }),
  });

  // Tracks every form status/value change as an incrementing counter so `tabIssues` always
  // recomputes - `statusChanges` alone does not emit a distinct value when the status string
  // stays the same (e.g. INVALID -> INVALID when the `required` error is replaced by `pattern`).
  private readonly formStatus = toSignal(
    merge(this.addForm.statusChanges, this.addForm.valueChanges).pipe(
      scan((count) => count + 1, 0),
    ),
    { initialValue: 0 },
  );

  public effectiveDraft = computed(() => this.manualDraft() ?? this.pending()?.[0]?.draft);

  public readonly tabIssues = computed<Partial<Record<AddTorrentTabId, string>>>(() => {
    this.formStatus(); // re-run when addForm validity changes
    const issues: Partial<Record<AddTorrentTabId, string>> = {};

    const activeRename =
      this.inputMode() === 'file'
        ? this.addForm.controls.fileGroup.controls.rename
        : this.addForm.controls.linkGroup.controls.rename;
    const renameErrors = activeRename.errors;
    const formErrors = this.addForm.errors;

    if (renameErrors?.['pattern']) {
      issues.general = this.translateService.instant(
        'components.add-torrent.tab.general.issue.invalid-fields',
      );
    } else if (formErrors?.['noServerSelected']) {
      issues.general = this.translateService.instant(
        'components.add-torrent.feedback.no-server-selected',
      );
    } else if (formErrors?.['addFailed']) {
      issues.general = this.translateService.instant('components.add-torrent.feedback.add-failed');
    }

    return issues;
  });

  public readonly hasActiveWarnings = computed(() =>
    Object.values(this.tabIssues()).some((issue) => !!issue),
  );

  public readonly filesTabDisabledReason = computed<string | null>(() => {
    if (this.inputMode() === 'link') {
      return this.translateService.instant('components.add-torrent.tab.files.disabled.link-mode');
    }
    if (this.inputMode() === 'folder') {
      return this.translateService.instant('components.add-torrent.tab.files.disabled.folder-mode');
    }
    const draft = this.effectiveDraft();
    if (!this.showTree() || !draft?.torrent?.files?.length) {
      return this.translateService.instant('components.add-torrent.tab.files.disabled.no-files');
    }
    return null;
  });

  public readonly filesTabDisabled = computed(() => this.filesTabDisabledReason() !== null);

  constructor() {
    effect(() => {
      // A file opened from the system waits until the link or folder dialog closes.
      if (this.inputMode() !== 'file') return;

      const pending = this.pending();
      const first = pending[0];
      if (this.currentDraft && first?.draft !== this.currentDraft) this.processedCount++;
      this.currentDraft = first?.draft ?? null;

      if (!first) {
        if (this.initialQueueCount() > 0) this.activeModal.close(true);
        return;
      }
      this.initialQueueCount.set(this.processedCount + pending.length);
      this.loadDraft(first, 'input');
    });

    effect(() => {
      if (this.activeTabId() === 'files' && this.filesTabDisabled()) {
        this.activeTabId.set('general');
      }
    });

    effect(() => {
      this.formStatus(); // re-run when addForm validity changes
      const activeRename =
        this.inputMode() === 'file'
          ? this.addForm.controls.fileGroup.controls.rename
          : this.addForm.controls.linkGroup.controls.rename;
      if (activeRename.invalid) {
        activeRename.markAsTouched();
      }
    });

    effect(() => {
      if (this.filesTabDisabled()) {
        this.fileStats.set(null);
      }
    });
  }

  public async ngOnInit(): Promise<void> {
    if (this.links().length > 0) {
      this.addForm.controls.linkGroup.controls.magnetLinks.setValue(this.links().join('\n'));
    }

    const settings = await this.addTorrentSettings.load();

    for (const k of Object.keys(settings) as (keyof AddTorrentSettings)[]) {
      const ctrl = this.addForm.get(k);
      if (ctrl && !ctrl.dirty) {
        const v = settings[k];
        if (k === 'tags' && typeof v === 'string') {
          ctrl.patchValue(
            v.split(',').map((t) => t.trim()),
            { emitEvent: false },
          );
        } else {
          ctrl.patchValue(v, { emitEvent: false });
        }
      }
    }

    if (typeof settings.folder === 'string') {
      this.addForm.controls.folderGroup.controls.folder.setValue(settings.folder ?? '', {
        emitEvent: false,
      });
    }
    if (typeof settings.recursive === 'boolean') {
      this.addForm.controls.folderGroup.controls.recursive.setValue(settings.recursive, {
        emitEvent: false,
      });
    }
  }

  public handleCancel(): void {
    if (this.inputMode() === 'file' && this.queueCount() > 0) {
      this.openFilesService.consumeCurrentDraft();
    } else {
      this.activeModal.dismiss();
    }
  }

  /** A loaded file counts too, even before anything about it was edited. */
  public hasUnsavedChanges(): boolean {
    return this.addForm.dirty || (this.inputMode() === 'file' && !!this.effectiveDraft());
  }

  public onLeave(): void {
    // The files that were waiting in the dialog were given up with it.
    if (this.inputMode() === 'file') this.openFilesService.pendingDrafts.set([]);
  }

  public onTreeChanged(event: FileTreeChange): void {
    this.savedFileState = event;
  }

  public selectTab(tabId: AddTorrentTabId): void {
    this.activeTabId.set(tabId);
  }

  public async handleSubmit(event: SubmitEvent | PointerEvent): Promise<void> {
    event.preventDefault();

    if (!this.canSubmit()) return;

    // Set before any `await` so a second invocation racing in on the same tick (e.g. a
    // double-click, or Enter plus a click) is blocked by canSubmit() instead of slipping
    // through the window before this flag would otherwise be set.
    this.isSubmitting.set(true);

    const serverId = this.serverStoreService.currentServerId();

    if (!serverId) {
      this.addForm.setErrors({ noServerSelected: true });
      this.isSubmitting.set(false);
      return;
    }

    // A new category is not created here: qBittorrent creates it when the torrent is added with
    // it, so a cancelled or failed add leaves none behind. New tags work the same way.
    const raw = this.addForm.getRawValue();
    const rename =
      this.inputMode() === 'file'
        ? raw.fileGroup.rename
        : this.inputMode() === 'link'
          ? raw.linkGroup.rename
          : undefined;

    const sharedOptions = {
      savepath: raw.savepath?.trim() || undefined,
      rename: rename?.trim() || undefined,
      category: raw.category?.trim() || undefined,
      tags: raw.tags?.join(',') || undefined,
      paused: raw.paused ? 'true' : 'false',
      skip_checking: raw.skip_checking ? 'true' : 'false',
      sequentialDownload: raw.sequentialDownload ? 'true' : 'false',
      firstLastPiecePrio: raw.firstLastPiecePrio ? 'true' : 'false',
      autoTMM: raw.autoTMM ? 'true' : 'false',
      root_folder: raw.root_folder === 'unset' ? undefined : raw.root_folder,
      upLimit:
        raw.transferRateLimits?.uploadLimit != null
          ? String(Math.round(raw.transferRateLimits.uploadLimit * 1024))
          : undefined,
      dlLimit:
        raw.transferRateLimits?.downloadLimit != null
          ? String(Math.round(raw.transferRateLimits.downloadLimit * 1024))
          : undefined,
      ratioLimit:
        raw.shareLimits?.ratioLimit != null ? String(raw.shareLimits.ratioLimit) : undefined,
      seedingTimeLimit:
        raw.shareLimits?.seedingTimeLimit != null
          ? String(raw.shareLimits.seedingTimeLimit)
          : undefined,
    };

    try {
      if (this.inputMode() === 'link') {
        // One job per link, so a link already on the server is reported on its own.
        for (const link of this.getMagnetLinks()) {
          const { infoHash, name } = parseMagnet(link);
          await this.torrentAddQueueService.enqueue({
            serverId,
            add: { urls: [link], torrents: [], options: sharedOptions },
            ...(infoHash && { infoHash }),
            ...(name && { displayName: name }),
          });
        }
      } else if (this.inputMode() === 'folder') {
        const entries = this.getSelectedFolderEntries();
        const generalSettings = await this.generalSettingsService.load();

        for (const entry of entries) {
          await this.torrentAddQueueService.enqueue({
            serverId,
            add: {
              torrents: [{ name: entry.name, path: entry.path }],
              options: { ...sharedOptions, rename: entry.name },
            },
            displayName: entry.name,
            infoHash: entry.hash ?? undefined,
            originalPath: entry.path,
            deleteOriginalOnSuccess: generalSettings.behavior.deleteTorrentFile,
          });
        }

        await this.addTorrentSettings.save({
          savepath: raw.savepath,
          paused: raw.paused,
          category: raw.category,
          tags: raw.tags?.join(',') || null,
          root_folder: raw.root_folder,
          skip_checking: raw.skip_checking,
          sequentialDownload: raw.sequentialDownload,
          firstLastPiecePrio: raw.firstLastPiecePrio,
          autoTMM: raw.autoTMM,
          transferRateLimits: raw.transferRateLimits,
          shareLimits: raw.shareLimits,
          folder: raw.folderGroup.folder,
          recursive: raw.folderGroup.recursive,
        });

        this.activeModal.close(true);

        return;
      } else {
        const selectedFile = this.selectedTorrentFile()!;
        const generalSettings = await this.generalSettingsService.load();
        await this.torrentAddQueueService.enqueue({
          serverId,
          add: { torrents: [selectedFile], options: sharedOptions },
          displayName: this.effectiveDraft()?.torrent?.name ?? selectedFile.name,
          infoHash: this.effectiveDraft()?.torrent?.infoHashV1?.trim().toLowerCase(),
          originalPath: this.effectiveDraft()?.originalPath,
          deleteOriginalOnSuccess: generalSettings.behavior.deleteTorrentFile,
          deleteOriginalOnDuplicate: true,
          trackers: this.effectiveDraft()?.torrent?.trackers,
          isPrivate: this.effectiveDraft()?.torrent?.isPrivate,
          ...this.buildPostAddFields(raw.shareLimits),
        });
      }

      await this.addTorrentSettings.save({
        savepath: raw.savepath,
        paused: raw.paused,
        category: raw.category,
        tags: raw.tags?.join(',') || null,
        root_folder: raw.root_folder,
        skip_checking: raw.skip_checking,
        sequentialDownload: raw.sequentialDownload,
        firstLastPiecePrio: raw.firstLastPiecePrio,
        autoTMM: raw.autoTMM,
        transferRateLimits: raw.transferRateLimits,
        shareLimits: raw.shareLimits,
        folder: raw.folderGroup.folder,
        recursive: raw.folderGroup.recursive,
      });

      if (this.inputMode() === 'link') {
        this.activeModal.close(true);
      } else {
        // The next draft is loaded by an effect that runs after this method returns. Until then the
        // form still holds the draft that was just enqueued, so clear it here - otherwise a quick
        // second Enter would enqueue the same torrent again (and fail once its file is deleted).
        // canSubmit() stays false until loadDraft() selects the next torrent.
        this.selectedTorrentFile.set(null);
        this.loadedDraftIdentifier.set(null);
        this.openFilesService.consumeCurrentDraft();
      }
    } catch (e) {
      console.error(AddTorrent.name, 'handleSubmit', '[AddTorrent] enqueue failed', e);
      this.addForm.setErrors({ addFailed: true });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  public canSubmit(): boolean {
    // Intentionally not `this.addForm.valid` - fileGroup/linkGroup are never disabled, so that
    // would require both groups valid and let an invalid inactive-mode rename block submission.
    if (this.hasActiveWarnings() || this.isSubmitting() || this.addForm.errors) return false;

    if (this.inputMode() === 'link') {
      return this.addForm.controls.linkGroup.valid && this.getMagnetLinks().length > 0;
    }
    if (this.inputMode() === 'folder') {
      return this.addForm.controls.folderGroup.valid && this.getSelectedFolderEntries().length > 0;
    }
    return this.addForm.controls.fileGroup.valid && this.selectedTorrentFile() !== null;
  }

  private getSelectedFolderEntries() {
    return this.generalTab()?.getSelectedFolderEntries() ?? [];
  }

  private getMagnetLinks(): string[] {
    return (this.addForm.controls.linkGroup.controls.magnetLinks.value ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }

  public async handleFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const fileList = input.files;
    if (!fileList || fileList.length === 0) return;

    this.initialQueueCount.set(0);
    this.processedCount = 0;
    this.currentDraft = null;
    this.loadedDraftIdentifier.set(null);

    const file = fileList[0];
    // Electron augments the DOM File object with an absolute `path`, not present in the
    // standard lib.dom typings.
    const filePath = (file as File & { path?: string }).path?.trim();

    let torrent: SelectedTorrentInput;
    if (filePath) {
      torrent = { name: file.name, path: filePath };
    } else {
      const buf = await file.arrayBuffer();
      torrent = { name: file.name, bytes: Array.from(new Uint8Array(buf)) };
    }

    try {
      const draft =
        'path' in torrent
          ? await window.bitbutler.torrent.parse({ source: 'manual', path: torrent.path })
          : await window.bitbutler.torrent.parse({
              source: 'manual',
              originalName: torrent.name,
              bytes: torrent.bytes,
            });
      this.openFilesService.pendingDrafts.set([{ draft, selected: torrent }]);
    } catch (e) {
      console.error(AddTorrent.name, 'handleFileSelected', 'manual parse failed:', e);
    } finally {
      input.value = '';
    }
  }

  private loadDraft(pending: PendingAddTorrent, _source: 'input' | 'manual'): void {
    const draft = pending.draft;
    const identifier = draft.torrent?.infoHashV1 ?? draft.originalPath;

    if (identifier && this.loadedDraftIdentifier() === identifier) {
      return;
    }
    this.loadedDraftIdentifier.set(identifier ?? null);

    const oldSettings = this.addForm.value;
    this.addForm.reset();
    this.addForm.patchValue(oldSettings);
    this.addForm.controls.fileGroup.controls.file.setErrors(null);
    this.manualDraft.set(null);
    this.savedFileState = null;

    if (!draft || draft.error) {
      this.showTree.set(false);
      return;
    }

    this.selectedTorrentFile.set(pending.selected);

    if (pending.selected.name) {
      this.addForm.controls.fileGroup.controls.file.setValue(pending.selected.name, {
        emitEvent: false,
      });
    } else if (draft.originalName) {
      this.addForm.controls.fileGroup.controls.file.setValue(draft.originalName, {
        emitEvent: false,
      });
    }

    const suggested =
      draft.torrent?.name?.trim() ?? draft.originalName?.replace(/\.torrent$/i, '') ?? '';

    const renameCtrl = this.addForm.controls.fileGroup.controls.rename;
    if (suggested && !renameCtrl.dirty) {
      renameCtrl.setValue(suggested, { emitEvent: false });
    }

    this.showTree.set(!!draft.torrent?.files?.length);
  }

  // Renames/priorities/share-limits all need the torrent registered server-side first, which can
  // take a few seconds - queued to the main process instead of awaited here so the modal can
  // advance to the next draft (or close) immediately after the add itself succeeds.
  private buildPostAddFields(
    shareLimits: ShareLimitValue | null | undefined,
  ): Pick<TorrentAddJobPayload, 'renames' | 'priorities' | 'shareLimits'> {
    const state = this.savedFileState;
    const inactiveLimit = shareLimits?.inactiveSeedingTimeLimit ?? null;
    const needsInactivePost = inactiveLimit !== null && inactiveLimit !== -2;

    return {
      renames: state?.renames ?? [],
      priorities: (state?.files ?? [])
        .filter((f) => (f.priority ?? 1) !== 1)
        .map((f) => ({ path: f.path, priority: f.priority ?? 0 })),
      shareLimits: needsInactivePost
        ? {
            ratioLimit: shareLimits?.ratioLimit ?? -2,
            seedingTimeLimit: shareLimits?.seedingTimeLimit ?? -2,
            inactiveSeedingTimeLimit: inactiveLimit,
          }
        : undefined,
    };
  }
}
