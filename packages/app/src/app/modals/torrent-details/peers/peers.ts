import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { faBan, faCircleInfo, faCode, faCopy, faPlus } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  CellContextMenuEvent,
  ColDef,
  GetRowIdParams,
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
import { SizeColumnFilter } from '../../../components/column-filters/size-column-filter/size-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { QbTorrentPeer } from '../../../models/torrent.model';
import { getFormattedCellValue } from '../../../pages/main/grid/context-menu/cell-value-formatter.util';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { LoadingOverlay } from '../../../pages/main/grid/overlays/loading-overlay/loading-overlay';
import { NoRowOverlay } from '../../../pages/main/grid/overlays/no-row-overlay/no-row-overlay';
import { ProgressCellRenderer } from '../../../pages/main/grid/renderers/progress-cell-renderer/progress-cell-renderer';
import { FilesizePipe } from '../../../pipes/filesize-pipe';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PeerBanService } from '../../../services/peer-ban.service';
import { PeersGridSettingsService } from '../../../services/peers-grid.settings.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { GridColumns } from '../../../utils/grid-columns';
import { setModalInput } from '../../../utils/modal-input';
import { sharedGridOptions } from '../../../utils/shared-grid-options';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';
import { FlagCellRenderer } from './flag-cell-renderer/flag-cell-renderer';
import { peerKey } from './peer.util';
import { PeersList } from './peers-list/peers-list';

@Component({
  selector: 'app-peers',
  imports: [AgGridAngular, BbBtnContent, PeersList, TranslatePipe],
  providers: [FilesizePipe],
  templateUrl: './peers.html',
  styleUrl: './peers.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Peers implements TorrentDetailTabComponent {
  private readonly dataService = inject(TorrentDetailsDataService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly themeService = inject(ThemeService);
  private readonly fileSizePipe = inject(FilesizePipe);
  private readonly translateService = inject(TranslateService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridContextMenuService = inject(GridContextMenuService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly peerBanService = inject(PeerBanService);

  protected readonly icons = { faPlus };

  /** Why no peer can be added, as in qBittorrent itself. */
  protected readonly addBlocked = computed(() => {
    const torrent = this.dataService.torrent();
    if (torrent?.properties.is_private) return 'private';
    const state = torrent?.data.state ?? '';
    if (state.startsWith('checking')) return 'checking';
    return state.startsWith('queued') ? 'queued' : null;
  });
  private readonly view = inject(TorrentListStateService).view;

  // The tab follows the torrent list: where that shows cards, a wide grid does not fit either.
  protected readonly asCards = computed(() => this.view() === 'cards');

  private readonly columns = new GridColumns<QbTorrentPeer>(inject(PeersGridSettingsService));
  private detailsOpen = false;

  private readonly countryItems = computed(() =>
    buildValueCounts(this.dataService.peers(), (p) => p.country),
  );
  private readonly connectionItems = computed(() =>
    buildValueCounts(this.dataService.peers(), (p) => p.connection),
  );
  private readonly clientItems = computed(() =>
    buildValueCounts(this.dataService.peers(), (p) => p.client),
  );

  public theme = this.themeService.effectiveMode;
  public peers: QbTorrentPeer[] = [];
  public loading = true;
  public bbDark = GRID_DARK_THEME;
  public bbLight = GRID_LIGHT_THEME;
  public gridOptions: GridOptions<QbTorrentPeer> = this.getGridOptions();
  public colDefs: ColDef<QbTorrentPeer>[] = this.getColDefs();

  constructor() {
    effect(() => {
      this.peers = this.dataService.peers();
      this.loading = this.dataService.peersLoading();
      this.changeDetectorRef.detectChanges();
    });
  }

  public onGridReady(e: GridReadyEvent<QbTorrentPeer>): void {
    void this.columns.restore(e.api);
  }

  public async openEditor(): Promise<void> {
    const { PeersEditor } = await import('../../peers-editor/peers-editor');
    const ref = this.modalLauncher.open(PeersEditor, { kind: 'dialog' });
    setModalInput(ref, 'hash', this.dataService.hash());
    await ref.result.catch(() => undefined);
  }

  /** Opens the window of one peer; a second click while it opens is ignored. */
  public async openDetails(peer: QbTorrentPeer): Promise<void> {
    if (this.detailsOpen) return;
    this.detailsOpen = true;
    try {
      const { PeerDetails } = await import('../../peer-details/peer-details');
      const ref = this.modalLauncher.open(PeerDetails, {
        kind: 'form',
        size: 'md',
        scrollable: true,
      });
      setModalInput(ref, 'peer', peer);
      setModalInput(ref, 'peers', this.dataService.peers);
      await ref.result.catch(() => undefined);
    } finally {
      this.detailsOpen = false;
    }
  }

  private buildRowMenu(e: CellContextMenuEvent<QbTorrentPeer>): ContextMenuEntry[] {
    const row = e.data;
    const details: ContextMenuEntry[] = row
      ? [
          {
            kind: 'item',
            id: 'peer.details',
            label: 'components.modals.peer-details.title',
            icon: faCircleInfo,
            action: () => void this.openDetails(row),
          },
          { kind: 'divider' },
        ]
      : [];
    return [
      ...details,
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
      ...(row?.ip ? this.banEntries(row.ip) : []),
    ];
  }

  private banEntries(ip: string): ContextMenuEntry[] {
    return [
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'peer.ban',
        label: 'services.peer-ban.ban',
        icon: faBan,
        variant: 'danger',
        action: () => void this.peerBanService.ban(ip),
      },
    ];
  }

  private getGridOptions(): GridOptions<QbTorrentPeer> {
    return {
      ...sharedGridOptions(this.translateService),
      ...this.columns.options,
      getRowId: (params: GetRowIdParams<QbTorrentPeer>) => peerKey(params.data),
      overlayComponentSelector: (params: IOverlayParams<QbTorrentPeer>) => {
        switch (params.overlayType) {
          case 'loading':
            return {
              component: LoadingOverlay,
              params: {
                title: this.translateService.instant(
                  'components.modals.torrent-details.peers.grid-options.loading.title',
                ),
                message: this.translateService.instant(
                  'components.modals.torrent-details.peers.grid-options.loading.message',
                ),
              },
            };

          case 'noRows':
          case 'noMatchingRows':
            return {
              component: NoRowOverlay,
              params: {
                message: this.translateService.instant(
                  'components.modals.torrent-details.peers.grid-options.no-rows.message',
                ),
              },
            };
          default:
            return undefined;
        }
      },
      onRowDoubleClicked: ({ data }) => {
        if (data) void this.openDetails(data);
      },
      onCellContextMenu: (e: CellContextMenuEvent<QbTorrentPeer>) => {
        this.contextMenuService.open({ items: this.buildRowMenu(e) });
      },
    };
  }

  private getColDefs(): ColDef<QbTorrentPeer>[] {
    return [
      {
        colId: 'country_code',
        field: 'country_code',
        width: 40,
        minWidth: 30,
        headerName: '',
        sortable: false,
        filter: false,
        resizable: false,
        cellRenderer: FlagCellRenderer,
      },
      {
        colId: 'country',
        field: 'country',
        width: 120,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.country',
        ),
        filter: SetColumnFilter,
        filterParams: {
          getItems: () => this.countryItems(),
        } satisfies Partial<SetColumnFilterParams>,
      },
      {
        colId: 'ip',
        field: 'ip',
        width: 150,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.ip',
        ),
        sortable: true,
        filter: TextColumnFilter,
      },
      {
        colId: 'port',
        field: 'port',
        width: 90,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.port',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'connection',
        field: 'connection',
        width: 140,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.connection',
        ),
        filter: SetColumnFilter,
        filterParams: {
          getItems: () => this.connectionItems(),
        } satisfies Partial<SetColumnFilterParams>,
      },
      {
        colId: 'flags',
        field: 'flags',
        width: 100,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.flags',
        ),
        filter: TextColumnFilter,
      },
      {
        colId: 'client',
        field: 'client',
        width: 160,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.client',
        ),
        filter: SetColumnFilter,
        filterParams: {
          getItems: () => this.clientItems(),
        } satisfies Partial<SetColumnFilterParams>,
      },
      {
        colId: 'progress',
        field: 'progress',
        width: 150,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.progress',
        ),
        valueGetter: (params: ValueGetterParams<QbTorrentPeer, number>): number => {
          const progress = params.data?.progress;

          if (!progress) return 0;
          if (progress === 0 || progress === 1) return progress * 100;
          return Number((progress * 100).toFixed(1));
        },
        valueFormatter: (params: ValueFormatterParams): string => `${params.value ?? 0}%`,
        cellRenderer: ProgressCellRenderer,
        filter: false,
      },
      {
        colId: 'progress_percentage',
        field: 'progress',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.progress_percentage',
        ),
        width: 130,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
        valueFormatter: (params: ValueFormatterParams<QbTorrentPeer, number>): string =>
          params.value != null ? (params.value * 100).toFixed(1) + '%' : '',
      },
      {
        colId: 'progress_raw',
        field: 'progress',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.progress_raw',
        ),
        width: 130,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
      },
      {
        colId: 'dl_speed',
        field: 'dl_speed',
        width: 160,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.dl_speed',
        ),
        valueFormatter: (params: ValueFormatterParams<QbTorrentPeer, number>) =>
          this.fileSizePipe.transform(params.value),
        filter: SizeColumnFilter,
      },
      {
        colId: 'dl_speed_raw',
        field: 'dl_speed',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.dl_speed_raw',
        ),
        width: 160,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
      },
      {
        colId: 'up_speed',
        field: 'up_speed',
        width: 140,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.up_speed',
        ),
        valueFormatter: (params: ValueFormatterParams<QbTorrentPeer, number>) =>
          this.fileSizePipe.transform(params.value),
        filter: SizeColumnFilter,
      },
      {
        colId: 'up_speed_raw',
        field: 'up_speed',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.up_speed_raw',
        ),
        width: 140,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
      },
      {
        colId: 'downloaded',
        field: 'downloaded',
        width: 130,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.downloaded',
        ),
        valueFormatter: (params: ValueFormatterParams<QbTorrentPeer, number>) =>
          this.fileSizePipe.transform(params.value),
        filter: SizeColumnFilter,
      },
      {
        colId: 'downloaded_raw',
        field: 'downloaded',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.downloaded_raw',
        ),
        width: 130,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
      },
      {
        colId: 'uploaded',
        field: 'uploaded',
        width: 120,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.uploaded',
        ),
        valueFormatter: (params: ValueFormatterParams<QbTorrentPeer, number>) =>
          this.fileSizePipe.transform(params.value),
        filter: SizeColumnFilter,
      },
      {
        colId: 'uploaded_raw',
        field: 'uploaded',
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.uploaded_raw',
        ),
        width: 120,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
        hide: true,
      },
      {
        colId: 'relevance',
        field: 'relevance',
        width: 130,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.relevance',
        ),
        filter: NumberColumnFilter,
      },
      {
        colId: 'files',
        field: 'files',
        width: 450,
        headerName: this.translateService.instant(
          'components.modals.torrent-details.peers.col-def.files',
        ),
        filter: false,
      },
    ];
  }
}
