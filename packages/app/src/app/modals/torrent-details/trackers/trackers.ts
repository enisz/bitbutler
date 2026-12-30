import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { faCode, faCopy } from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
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
import { ContextMenuService } from '../../../services/context-menu.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TrackersGridSettingsService } from '../../../services/trackers-grid.settings.service';
import { GridColumns } from '../../../utils/grid-columns';
import { sharedGridOptions } from '../../../utils/shared-grid-options';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';
import { TrackersList } from './trackers-list/trackers-list';

@Component({
  selector: 'app-trackers',
  imports: [AgGridAngular, TrackersList],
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
