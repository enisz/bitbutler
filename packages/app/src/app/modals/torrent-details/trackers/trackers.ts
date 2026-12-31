import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import {
  faCode,
  faCopy,
  faFileImport,
  faPen,
  faPlus,
  faTrashCan,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  CellContextMenuEvent,
  ColDef,
  GridOptions,
  GridReadyEvent,
  IOverlayParams,
  ValueFormatterParams,
  ValueGetterParams,
} from 'ag-grid-community';
import { GRID_DARK_THEME, GRID_LIGHT_THEME } from '../../../app.const';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { NumberColumnFilter } from '../../../components/column-filters/number-column-filter/number-column-filter';
import {
  SetColumnFilter,
  SetColumnFilterParams,
  buildValueCounts,
} from '../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { QbTorrentTracker, QbTrackerStatus } from '../../../models/qbittorrent.model';
import { getFormattedCellValue } from '../../../pages/main/grid/context-menu/cell-value-formatter.util';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { LoadingOverlay } from '../../../pages/main/grid/overlays/loading-overlay/loading-overlay';
import { NoRowOverlay } from '../../../pages/main/grid/overlays/no-row-overlay/no-row-overlay';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ThemeService } from '../../../services/theme.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TrackerMergeService } from '../../../services/tracker-merge.service';
import { TrackersGridSettingsService } from '../../../services/trackers-grid.settings.service';
import { escapeHtml } from '../../../utils/escape-html';
import { GridColumns } from '../../../utils/grid-columns';
import { setModalInput } from '../../../utils/modal-input';
import { sharedGridOptions } from '../../../utils/shared-grid-options';
import { trackerSource } from '../../../utils/trackers';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';
import { TrackersList } from './trackers-list/trackers-list';

const KEY = 'components.modals.torrent-details.trackers';

@Component({
  selector: 'app-trackers',
  imports: [AgGridAngular, TranslatePipe, BbBtnContent, TrackersList],
  templateUrl: './trackers.html',
  styleUrl: './trackers.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Trackers implements TorrentDetailTabComponent {
  private readonly dataService = inject(TorrentDetailsDataService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly themeService = inject(ThemeService);
  private readonly translateService = inject(TranslateService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridContextMenuService = inject(GridContextMenuService);
  private readonly view = inject(TorrentListStateService).view;
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly trackerMerge = inject(TrackerMergeService);

  protected readonly icons = { faFileImport, faPlus };

  /** The addresses of the real trackers, without DHT, PeX and LSD. */
  protected readonly addresses = computed(() =>
    this.dataService
      .trackers()
      .map(({ url }) => url)
      .filter((url) => !trackerSource(url)),
  );

  // The tab follows the torrent list: where that shows cards, a wide grid does not fit either.
  protected readonly asCards = computed(() => this.view() === 'cards');

  private readonly columns = new GridColumns<QbTorrentTracker>(inject(TrackersGridSettingsService));

  private readonly statusItems = computed(() =>
    buildValueCounts(this.dataService.trackers(), (t) => this.trackerStatusLabel(t.status)),
  );

  public theme = this.themeService.effectiveMode;
  public trackers: QbTorrentTracker[] = [];
  public loading = true;
  public bbDark = GRID_DARK_THEME;
  public bbLight = GRID_LIGHT_THEME;
  public gridOptions: GridOptions<QbTorrentTracker> = this.getGridOptions();
  public colDefs: ColDef<QbTorrentTracker>[] = this.getColDefs();

  constructor() {
    effect(() => {
      this.trackers = this.dataService.trackers();
      this.loading = this.dataService.trackersLoading();
      this.changeDetectorRef.detectChanges();
    });
  }

  public onGridReady(e: GridReadyEvent<QbTorrentTracker>): void {
    void this.columns.restore(e.api);
  }

  /** Opens the editor for one tracker, or for new ones. */
  public async openEditor(url: string | null = null): Promise<void> {
    const { TrackersEditor } = await import('../../trackers-editor/trackers-editor');
    const ref = this.modalLauncher.open(TrackersEditor, { kind: 'dialog' });
    setModalInput(ref, 'hash', this.dataService.hash());
    setModalInput(ref, 'url', url);
    setModalInput(ref, 'known', this.addresses());
    try {
      await ref.result;
    } catch {
      return; // dismissed
    }
    this.dataService.trackersChanged();
  }

  public async remove(url: string): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      `${KEY}.remove-confirm.title`,
      // The dialog shows its message as HTML, and an address can hold `&`.
      { text: `${KEY}.remove-confirm.message`, data: { url: escapeHtml(url) } },
      `${KEY}.remove`,
      undefined,
      undefined,
      faTrashCan,
    );
    const serverId = this.serverStoreService.currentServerId();
    if (!confirmed || !serverId) return;

    try {
      await this.qbService.torrents.removeTrackers(serverId, this.dataService.hash(), [url], {
        suppressErrors: true,
      });
    } catch (err) {
      this.showError('remove', err, `${KEY}.toast.remove-failed-title`);
    }
    this.dataService.trackersChanged();
  }

  /** Takes over the trackers of a .torrent file of the same torrent. */
  public async addFromFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;
    const failedTitle = `${KEY}.toast.file-failed-title`;

    try {
      const { torrent, error } = await window.bitbutler.torrent.parse({
        source: 'manual',
        originalName: file.name,
        bytes: Array.from(new Uint8Array(await file.arrayBuffer())),
      });
      if (!torrent) throw new Error(error?.message ?? file.name);

      const hash = this.dataService.hash().toLowerCase();
      // qBittorrent identifies a v2 torrent by the first 40 characters of its hash.
      const hashes = [torrent.infoHashV1, torrent.infoHashV2?.slice(0, 40)];
      if (!hashes.some((h) => h?.toLowerCase() === hash)) {
        this.toastService.danger(
          this.translateService.instant(`${KEY}.toast.other-torrent`),
          this.translateService.instant(failedTitle),
        );
        return;
      }

      const merge = await this.trackerMerge.find(hash, torrent);
      if (!merge) {
        this.toastService.info(
          this.translateService.instant(`${KEY}.toast.nothing-new`),
          this.translateService.instant(`${KEY}.toast.nothing-new-title`),
        );
      } else {
        await this.trackerMerge.apply(merge);
        this.dataService.trackersChanged();
      }
    } catch (err) {
      this.showError('addFromFile', err, failedTitle);
    } finally {
      input.value = '';
    }
  }

  private showError(method: string, err: unknown, titleKey: string): void {
    console.error(Trackers.name, method, err);
    this.toastService.danger(
      // The toast shows HTML, and the server can repeat the address in its message.
      escapeHtml(err instanceof Error ? err.message : String(err)),
      this.translateService.instant(titleKey),
    );
  }

  protected openCardMenu({ tracker, event }: { tracker: QbTorrentTracker; event: MouseEvent }) {
    this.contextMenuService.openAt(event.clientX, event.clientY, {
      items: [
        {
          kind: 'item',
          id: 'tracker.copy',
          label: `${KEY}.copy`,
          icon: faCopy,
          action: () =>
            this.gridContextMenuService.copyToClipboard(
              tracker.url,
              this.translateService.instant(`${KEY}.col-def.url`),
            ),
        },
        ...this.editEntries(tracker.url),
      ],
    });
  }

  private editEntries(url: string): ContextMenuEntry[] {
    if (trackerSource(url)) return [];
    return [
      {
        kind: 'item',
        id: 'tracker.edit',
        label: 'general.button.edit',
        icon: faPen,
        action: () => void this.openEditor(url),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'tracker.remove',
        label: `${KEY}.remove`,
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.remove(url),
      },
    ];
  }

  private trackerStatusLabel(status: QbTrackerStatus): string {
    const keyMap: Record<number, string> = {
      [QbTrackerStatus.Disabled]: 'components.modals.torrent-details.trackers.status.disabled',
      [QbTrackerStatus.NotContacted]:
        'components.modals.torrent-details.trackers.status.not-contacted',
      [QbTrackerStatus.Working]: 'components.modals.torrent-details.trackers.status.working',
      [QbTrackerStatus.Updating]: 'components.modals.torrent-details.trackers.status.updating',
      [QbTrackerStatus.NotWorking]: 'components.modals.torrent-details.trackers.status.not-working',
    };
    return this.translateService.instant(keyMap[status] ?? String(status));
  }

  private buildRowMenu(e: CellContextMenuEvent<QbTorrentTracker>): ContextMenuEntry[] {
    const row = e.data;
    return [
      {
        kind: 'item',
        id: 'copy.cellValue',
        label: 'pages.main.grid.context-menu.item.copy-cell-value',
        icon: faCopy,
        action: () =>
          this.gridContextMenuService.copyToClipboard(
            getFormattedCellValue(e) ?? '',
            String(e.colDef?.headerName ?? ''),
          ),
      },
      {
        kind: 'item',
        id: 'copy.json',
        label: 'pages.main.grid.context-menu.item.copy-row-as-json',
        icon: faCode,
        action: () =>
          this.gridContextMenuService.copyToClipboard(
            JSON.stringify(row, null, 2),
            this.translateService.instant('pages.main.grid.context-menu.field.row-as-json'),
          ),
      },
      ...(row ? this.editEntries(row.url) : []),
    ];
  }

  private getGridOptions(): GridOptions<QbTorrentTracker> {
    return {
      ...sharedGridOptions(this.translateService),
      ...this.columns.options,
      overlayComponentSelector: (params: IOverlayParams<QbTorrentTracker>) => {
        switch (params.overlayType) {
          case 'loading':
            return {
              component: LoadingOverlay,
              params: {
                title: this.translateService.instant(
                  'components.modals.torrent-details.trackers.grid-options.loading.title',
                ),
                message: this.translateService.instant(
                  'components.modals.torrent-details.trackers.grid-options.loading.message',
                ),
              },
            };

          case 'noRows':
            return {
              component: NoRowOverlay,
              params: {
                message: this.translateService.instant(
                  'components.modals.torrent-details.trackers.grid-options.no-rows.message',
                ),
              },
            };

          case 'noMatchingRows':
            return {
              component: NoRowOverlay,
              params: {
                message: this.translateService.instant(
                  'components.modals.torrent-details.trackers.grid-options.no-matching-rows.message',
                ),
              },
            };

          default:
            return undefined;
        }
      },
      onCellContextMenu: (e: CellContextMenuEvent<QbTorrentTracker>) => {
        this.contextMenuService.open({ items: this.buildRowMenu(e) });
      },
    };
  }

  private getColDefs(): ColDef<QbTorrentTracker>[] {
    return [
      {
        colId: 'tier',
        field: 'tier',
        width: 90,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.tier',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'url',
        field: 'url',
        width: 590,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.url',
        ),
        filter: TextColumnFilter,
      },
      {
        colId: 'status',
        field: 'status',
        width: 140,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.status',
        ),
        valueFormatter: (params: ValueFormatterParams<QbTorrentTracker, QbTrackerStatus>) =>
          this.trackerStatusLabel(params.value ?? QbTrackerStatus.Disabled),
        filterValueGetter: (params: ValueGetterParams<QbTorrentTracker>) =>
          this.trackerStatusLabel(params.data?.status ?? QbTrackerStatus.Disabled),
        filter: SetColumnFilter,
        filterParams: {
          getItems: () => this.statusItems(),
        } satisfies Partial<SetColumnFilterParams>,
      },
      {
        colId: 'num_peers',
        field: 'num_peers',
        width: 100,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.num_peers',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'num_seeds',
        field: 'num_seeds',
        width: 100,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.num_seeds',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'num_leeches',
        field: 'num_leeches',
        width: 120,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.num_leeches',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'num_downloaded',
        field: 'num_downloaded',
        width: 190,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.num_downloaded',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'msg',
        field: 'msg',
        width: 260,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.trackers.col-def.msg',
        ),
        filter: false,
      },
    ];
  }
}
