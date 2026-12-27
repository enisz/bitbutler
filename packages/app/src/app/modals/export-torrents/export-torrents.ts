import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  computed,
  inject,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  BbeServerInfo,
  ExportCategoryScope,
  ExportScope,
  ExportStartPayload,
  ExportTagScope,
} from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faFileExport,
  faFolderOpen,
  faRotate,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { BbProgress } from '../../components/bb-progress/bb-progress';
import { BbSectionCard } from '../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../components/bb-spinner/bb-spinner';
import { BbRadio } from '../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../components/form-controls/bb-radio-group/bb-radio-group';
import { BbSwitch } from '../../components/form-controls/bb-switch/bb-switch';
import { AutofocusDirective } from '../../directives/autofocus';
import { FilesizePipe } from '../../pipes/filesize-pipe';
import { ExportService } from '../../services/export.service';
import { FilterService } from '../../services/filter.service';
import { SelectionStoreService } from '../../services/selection-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';

@Component({
  selector: 'app-export-torrents',
  standalone: true,
  imports: [
    BbRadio,
    BbRadioGroup,
    BbSectionCard,
    ReactiveFormsModule,
    TranslatePipe,
    DecimalPipe,
    FilesizePipe,
    BbProgress,
    BbSwitch,
    FontAwesomeModule,
    BbSpinner,
    BbBtnContent,
    AutofocusDirective,
  ],
  templateUrl: './export-torrents.html',
  styleUrl: './export-torrents.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportTorrents implements OnInit {
  private readonly activeModal = inject(NgbActiveModal);
  readonly exportService = inject(ExportService);
  private readonly filterService = inject(FilterService);
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly injector = inject(Injector);

  /**
   * The filtered and selected scopes only make sense over the torrent list, where the filters and
   * the selection can be seen. Elsewhere (settings) the whole server is exported.
   */
  readonly onTorrentList = inject(Router).url.startsWith('/pages/torrent-list');

  public readonly icons = {
    faFolderOpen,
    faFileExport,
    faXmark,
    faRotate,
    faTriangleExclamation,
  };

  /** Where the last export went, so a retry writes to the same place without asking again. */
  private target: { destDir: string; filename: string } | null = null;

  exportForm!: FormGroup;

  private scopeValue!: ReturnType<typeof toSignal<ExportScope>>;

  readonly serverInfo = signal<BbeServerInfo | null>(null);
  readonly serverInfoLoading = signal(true);
  readonly serverInfoError = signal<string | null>(null);

  readonly serverName = computed(() => this.serverStore.currentServer()?.name ?? '');
  readonly serverUrl = computed(() => {
    const s = this.serverStore.currentServer();
    return s ? `${s.protocol}://${s.host}:${s.port}` : '';
  });

  readonly allCount = computed(() => this.torrentStore.torrents().length);
  readonly filteredCount = computed(() => this.filterService.filtered().length);
  readonly selectedCount = computed(() => this.selectionStore.selected().length);
  readonly hasSelection = computed(() => this.selectedCount() > 0);
  readonly hasFiltered = computed(() => this.filteredCount() > 0);

  readonly exportedTorrents = computed(() => {
    switch (this.onTorrentList ? this.scopeValue?.() : 'all') {
      case 'selected':
        return this.selectionStore.selected();
      case 'filtered':
        return this.filterService.filtered();
      default:
        return this.torrentStore.torrents();
    }
  });

  readonly allCategoriesCount = computed(() => this.torrentStore.categoriesMap().size);
  readonly allTagsCount = computed(() => this.torrentStore.tagsSet().size);

  readonly phase = this.exportService.exportPhase;
  readonly state = this.exportService.exportState;

  readonly isRunning = computed(() => this.phase() === 'running');
  readonly isDone = computed(() => this.phase() === 'done');
  readonly isError = computed(() => this.phase() === 'error');

  readonly progressPct = computed(() => {
    const s = this.state();
    return s.total > 0 ? s.current / s.total : 0;
  });

  readonly exportedCount = computed(() => {
    const s = this.state();
    return s.total - s.skipped;
  });

  ngOnInit(): void {
    const currentServer = this.serverStore.currentServer();

    if (
      currentServer &&
      currentServer.export_available !== null &&
      currentServer.webapi_version !== null &&
      currentServer.qb_version !== null
    ) {
      this.serverInfo.set({
        webapiVersion: currentServer.webapi_version,
        qbVersion: currentServer.qb_version,
        isFullMode: currentServer.export_available === 1,
      });
      this.serverInfoLoading.set(false);
    } else if (currentServer) {
      const serverId = currentServer.id;
      window.bitbutler.export
        .getServerInfo(serverId)
        .then((info) => {
          this.serverInfo.set(info);
          this.serverInfoLoading.set(false);

          // The main process persists the info it just fetched; reload the store to pick it up.
          this.serverStore
            .refresh()
            .catch((e: unknown) =>
              console.error(ExportTorrents.name, 'ngOnInit', 'connection info self-heal failed', e),
            );
        })
        .catch((err: unknown) => {
          this.serverInfoError.set((err as Error)?.message ?? String(err));
          this.serverInfoLoading.set(false);
        });
    } else {
      this.serverInfoLoading.set(false);
    }

    this.exportForm = new FormGroup({
      scope: new FormControl<ExportScope>('all', { nonNullable: true }),
      onlyUsedCategories: new FormControl(false, { nonNullable: true }),
      onlyUsedTags: new FormControl(false, { nonNullable: true }),
    });

    const scopeControl = this.exportForm.get('scope')!;
    this.scopeValue = runInInjectionContext(this.injector, () =>
      toSignal(scopeControl.valueChanges, { initialValue: scopeControl.value as ExportScope }),
    );
  }

  /** The archive's suggested name: the server's name and today's date. */
  private suggestedName(): string {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const server = (this.serverStore.currentServer()?.name ?? 'export')
      .toLowerCase()
      .replace(/\s+/g, '-');
    return `${server}-${date}`;
  }

  /** Asks where to save with the native dialog, then exports there. */
  async startExport(): Promise<void> {
    const target = await window.bitbutler.export.pickSavePath(this.suggestedName());
    if (!target) return;
    this.target = target;
    this.export(target);
  }

  /** Exports again to the place already chosen. */
  async retryExport(): Promise<void> {
    if (this.target) this.export(this.target);
    else await this.startExport();
  }

  private export(target: { destDir: string; filename: string }): void {
    const { onlyUsedCategories, onlyUsedTags } = this.exportForm.getRawValue();
    const scope: ExportScope = this.onTorrentList ? this.exportForm.getRawValue().scope : 'all';
    const hashes = this.exportedTorrents().map((t) => t.hash);
    const categoryScope: ExportCategoryScope = onlyUsedCategories ? 'assigned' : 'all';
    const tagScope: ExportTagScope = onlyUsedTags ? 'assigned' : 'all';
    const payload: ExportStartPayload = {
      serverId: this.serverStore.currentServer()?.id ?? '',
      serverName: this.serverStore.currentServer()?.name ?? '',
      scope,
      categoryScope,
      tagScope,
      hashes,
      destDir: target.destDir,
      filename: target.filename,
    };

    this.exportService.startExport(hashes.length);
    window.bitbutler.export.start(payload);
  }

  cancelExport(): void {
    this.exportService.cancelExport();
  }

  showInFolder(): void {
    const p = this.state().doneEvent?.path;
    if (p) void window.bitbutler.electron.showItemInFolder(p);
  }

  isBusy(): boolean {
    return this.isRunning();
  }

  close(): void {
    if (this.isRunning()) return;
    this.exportService.resetExport();
    this.activeModal.dismiss();
  }

  onLeave(): void {
    this.exportService.resetExport();
  }
}
