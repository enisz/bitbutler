import { TranslateService } from '@ngx-translate/core';
import {
  CellContextMenuEvent,
  CellValueChangedEvent,
  ColDef,
  ColumnHeaderContextMenuEvent,
  ColumnState,
  GetRowIdParams,
  GridApi,
  GridOptions,
  GridReadyEvent,
  IOverlayParams,
  PostSortRowsParams,
  RowClassParams,
  RowClickedEvent,
  RowDoubleClickedEvent,
  SelectionChangedEvent,
  ValueFormatterParams,
  ValueGetterParams,
} from 'ag-grid-community';
import { GRID_ROW_MUTED_CLASS } from '../../../app.const';
import { formatProgressPercent } from '../../../components/bb-progress/format-progress-percent';
import { BooleanColumnFilter } from '../../../components/column-filters/boolean-column-filter/boolean-column-filter';
import {
  DatepickerRangeFilter,
  DatepickerRangeFilterParams,
} from '../../../components/column-filters/datepicker-range-filter/datepicker-range-filter';
import { DurationColumnFilter } from '../../../components/column-filters/duration-column-filter/duration-column-filter';
import { NumberColumnFilter } from '../../../components/column-filters/number-column-filter/number-column-filter';
import { RatioLimitColumnFilter } from '../../../components/column-filters/ratio-limit-column-filter/ratio-limit-column-filter';
import {
  SetColumnFilter,
  SetColumnFilterParams,
} from '../../../components/column-filters/set-column-filter/set-column-filter';
import { SizeColumnFilter } from '../../../components/column-filters/size-column-filter/size-column-filter';
import { TextColumnFilter } from '../../../components/column-filters/text-column-filter/text-column-filter';
import { TimeLimitColumnFilter } from '../../../components/column-filters/time-limit-column-filter/time-limit-column-filter';
import { Torrent, TorrentState } from '../../../models/torrent.model';
import { ContextMenuService } from '../../../services/context-menu.service';
import {
  FilterService,
  GRID_FILTER_INITIAL,
  hasExternalFilter,
  matchesExternalFilters,
} from '../../../services/filter.service';
import { GridStateService } from '../../../services/grid-state.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { UiFormatService } from '../../../services/ui-format.service';
import { sharedGridOptions } from '../../../utils/shared-grid-options';
import { splitTags } from '../../../utils/split-tags';
import { GridContextMenuService } from './context-menu/grid-context-menu.service';
import { openHeaderMenu } from './context-menu/open-header-menu';
import { isGroupRow } from './grid-groups.service';
import { LoadingOverlay } from './overlays/loading-overlay/loading-overlay';
import { NoRowOverlay } from './overlays/no-row-overlay/no-row-overlay';
import { CodeCellRenderer } from './renderers/code-cell-renderer/code-cell-renderer';
import { CompactProgressCellRenderer } from './renderers/compact-progress-cell-renderer/compact-progress-cell-renderer';
import { GroupRowRenderer } from './renderers/group-row-renderer/group-row-renderer';
import {
  TorrentGridContext,
  highlightSelector,
} from './renderers/highlight-cell-renderer/highlight-cell-renderer';
import { labelSelector } from './renderers/label-cell-renderer/label-cell-renderer';
import { noteSelector } from './renderers/note-cell-renderer/note-cell-renderer';
import { ProgressCellRenderer } from './renderers/progress-cell-renderer/progress-cell-renderer';
import { StatusDotCellRenderer } from './renderers/status-dot-cell-renderer/status-dot-cell-renderer';

type TorrentDateField = 'added_on' | 'last_activity' | 'seen_complete' | 'completion_on';

/** qBittorrent uses <= 0 as a "not applicable" sentinel for these fields (e.g. an incomplete torrent's `completion_on`). */
function torrentDateValues(torrents: readonly Torrent[], field: TorrentDateField): number[] {
  return torrents.map((t) => t[field]).filter((v) => v > 0);
}

export function minTorrentDate(torrents: readonly Torrent[], field: TorrentDateField): Date | null {
  const values = torrentDateValues(torrents, field);
  return values.length === 0 ? null : new Date(Math.min(...values) * 1000);
}

export function maxTorrentDate(torrents: readonly Torrent[], field: TorrentDateField): Date | null {
  const values = torrentDateValues(torrents, field);
  return values.length === 0 ? null : new Date(Math.max(...values) * 1000);
}

export function getGridColDefs(
  uiFormatService: UiFormatService,
  translateService: TranslateService,
  torrentStoreService: TorrentStoreService,
): ColDef<Torrent>[] {
  return [
    {
      colId: 'status_dot',
      field: 'state',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.status_dot'),
      headerClass: 'bb-header-no-text',
      minWidth: 40,
      width: 44,
      resizable: false,
      cellRenderer: StatusDotCellRenderer,
      valueFormatter: (params: ValueFormatterParams<Torrent, TorrentState>): string =>
        params.value ? translateService.instant('torrent.state.' + params.value) : '',
    },
    {
      colId: 'name',
      field: 'name',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.name'),
      width: 590,
      // Without it nothing tells which torrent a row is.
      lockVisible: true,
      cellRendererSelector: highlightSelector,
      filter: TextColumnFilter,
    },
    {
      colId: 'note',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.note'),
      headerClass: 'bb-header-no-text',
      minWidth: 40,
      width: 44,
      resizable: false,
      valueGetter: ({ data, context }: ValueGetterParams<Torrent>): string | undefined =>
        (data && (context as TorrentGridContext).getNote(data.hash)) || undefined,
      // Only whether there is one: ascending puts those first.
      comparator: (a?: string, b?: string) => Number(!a) - Number(!b),
      cellRendererSelector: noteSelector,
    },
    {
      colId: 'hash',
      field: 'hash',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.hash'),
      width: 340,
      cellRenderer: CodeCellRenderer,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'progress',
      field: 'progress',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.progress'),
      width: 135,
      cellRenderer: ProgressCellRenderer,
      // ProgressCellRenderer's color depends on row.state, not just this column's progress
      // value - without this, ag-grid skips refresh() when progress is unchanged but state
      // isn't, leaving the bar showing a stale color.
      equals: () => false,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>): string =>
        params.value != null ? formatProgressPercent(params.value * 100) : '',
    },
    {
      colId: 'progress_compact',
      field: 'progress',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.progress_compact'),
      width: 150,
      minWidth: 150,
      cellRenderer: CompactProgressCellRenderer,
      // Same staleness concern as the progress column - color depends on row.state.
      equals: () => false,
      hide: true,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>): string =>
        params.value != null ? formatProgressPercent(params.value * 100) : '',
    },
    {
      colId: 'progress_percentage',
      field: 'progress',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.progress_percentage'),
      width: 110,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>): string =>
        params.value != null ? formatProgressPercent(params.value * 100) : '',
    },
    {
      colId: 'progress_raw',
      field: 'progress',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.progress_raw'),
      width: 100,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'size',
      field: 'size',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.size'),
      width: 135,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
    },
    {
      colId: 'size_raw',
      field: 'size',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.size_raw'),
      width: 135,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'total_size',
      field: 'total_size',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.total_size'),
      width: 135,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'total_size_raw',
      field: 'total_size',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.total_size_raw'),
      width: 135,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'completed',
      field: 'completed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.completed'),
      width: 135,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'completed_raw',
      field: 'completed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.completed_raw'),
      width: 135,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'amount_left',
      field: 'amount_left',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.amount_left'),
      width: 130,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'amount_left_raw',
      field: 'amount_left',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.amount_left_raw'),
      width: 130,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'downloaded',
      field: 'downloaded',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.downloaded'),
      width: 150,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
    },
    {
      colId: 'downloaded_raw',
      field: 'downloaded',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.downloaded_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'downloaded_session',
      field: 'downloaded_session',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.downloaded_session'),
      width: 195,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'downloaded_session_raw',
      field: 'downloaded_session',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.downloaded_session_raw',
      ),
      width: 195,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'uploaded',
      field: 'uploaded',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.uploaded'),
      width: 150,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
    },
    {
      colId: 'uploaded_raw',
      field: 'uploaded',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.uploaded_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'uploaded_session',
      field: 'uploaded_session',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.uploaded_session'),
      width: 175,
      valueFormatter: uiFormatService.fileSize,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'uploaded_session_raw',
      field: 'uploaded_session',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.uploaded_session_raw'),
      width: 175,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'dlspeed',
      field: 'dlspeed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.dlspeed'),
      width: 165,
      valueFormatter: uiFormatService.fileSizePerSecond,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
    },
    {
      colId: 'dlspeed_raw',
      field: 'dlspeed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.dlspeed_raw'),
      width: 165,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'upspeed',
      field: 'upspeed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.upspeed'),
      width: 165,
      valueFormatter: uiFormatService.fileSizePerSecond,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
    },
    {
      colId: 'upspeed_raw',
      field: 'upspeed',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.upspeed_raw'),
      width: 165,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'ratio',
      field: 'ratio',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.ratio'),
      width: 105,
      valueFormatter: uiFormatService.ratio,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
    },
    {
      colId: 'ratio_raw',
      field: 'ratio',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.ratio_raw'),
      width: 105,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'eta',
      field: 'eta',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.eta'),
      width: 220,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>): string =>
        params.data?.state === 'uploading' ||
        params.data?.state === 'pausedUP' ||
        params.data?.state === 'stoppedUP' ||
        params.data?.state === 'queuedUP' ||
        params.data?.state === 'stalledUP' ||
        params.data?.state === 'checkingUP' ||
        params.data?.state === 'forcedUP'
          ? ''
          : uiFormatService.durationSeconds(params, 2),
      filter: DurationColumnFilter,
    },
    {
      colId: 'eta_raw',
      field: 'eta',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.eta_raw'),
      width: 100,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'added_on',
      field: 'added_on',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.added_on'),
      width: 170,
      valueFormatter: uiFormatService.localTimestamp,
      filter: DatepickerRangeFilter,
      filterParams: {
        getMinDate: () => minTorrentDate(torrentStoreService.torrentsArray(), 'added_on'),
        getMaxDate: () => maxTorrentDate(torrentStoreService.torrentsArray(), 'added_on'),
      } satisfies Partial<DatepickerRangeFilterParams>,
      sort: 'desc',
      cellClass: 'tabular-nums',
    },
    {
      colId: 'state',
      field: 'state',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.state'),
      width: 140,
      filter: SetColumnFilter,
      filterParams: {
        getItems: () => torrentStoreService.statesWithCounts(),
      } satisfies Partial<SetColumnFilterParams>,
      hide: true,
    },
    {
      colId: 'state_hr',
      field: 'state',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.state_hr'),
      width: 220,
      hide: true,
      valueFormatter: (params: ValueFormatterParams<Torrent, TorrentState>): string =>
        params.value ? translateService.instant('torrent.state.' + params.value) : '',
    },
    {
      colId: 'category',
      field: 'category',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.category'),
      width: 180,
      cellRendererSelector: labelSelector('category'),
      filter: SetColumnFilter,
      filterParams: {
        getItems: () => torrentStoreService.categoriesWithCounts(),
      } satisfies Partial<SetColumnFilterParams>,
      hide: true,
    },
    {
      colId: 'category_raw',
      field: 'category',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.category_raw'),
      width: 180,
      filter: SetColumnFilter,
      filterParams: {
        getItems: () => torrentStoreService.categoriesWithCounts(),
      } satisfies Partial<SetColumnFilterParams>,
      hide: true,
    },
    {
      colId: 'tags',
      field: 'tags',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.tags'),
      width: 180,
      cellRendererSelector: labelSelector('tag'),
      filter: SetColumnFilter,
      filterParams: {
        getItems: () => torrentStoreService.tagsWithCounts(),
        getValues: (v) => splitTags(String(v ?? '')),
      } satisfies Partial<SetColumnFilterParams>,
      hide: true,
    },
    {
      colId: 'tags_raw',
      field: 'tags',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.tags_raw'),
      width: 180,
      filter: SetColumnFilter,
      filterParams: {
        getItems: () => torrentStoreService.tagsWithCounts(),
        getValues: (v) => splitTags(String(v ?? '')),
      } satisfies Partial<SetColumnFilterParams>,
      hide: true,
    },
    {
      colId: 'tracker',
      field: 'tracker',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.tracker'),
      width: 590,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'trackers_count',
      field: 'trackers_count',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.trackers_count'),
      width: 115,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'dl_limit',
      field: 'dl_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.dl_limit'),
      width: 150,
      valueFormatter: uiFormatService.fileSizePerSecond,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'dl_limit_raw',
      field: 'dl_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.dl_limit_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'up_limit',
      field: 'up_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.up_limit'),
      width: 130,
      valueFormatter: uiFormatService.fileSizePerSecond,
      cellClass: 'tabular-nums',
      filter: SizeColumnFilter,
      hide: true,
    },
    {
      colId: 'up_limit_raw',
      field: 'up_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.up_limit_raw'),
      width: 130,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'max_ratio',
      field: 'max_ratio',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.max_ratio'),
      width: 125,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.ratioLimit,
      filter: RatioLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'max_ratio_raw',
      field: 'max_ratio',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.max_ratio_raw'),
      width: 125,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'ratio_limit',
      field: 'ratio_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.ratio_limit'),
      width: 135,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.ratioLimit,
      filter: RatioLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'ratio_limit_raw',
      field: 'ratio_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.ratio_limit_raw'),
      width: 135,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'seeding_time',
      field: 'seeding_time',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.seeding_time'),
      width: 250,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>) =>
        uiFormatService.durationSeconds(params, 2),
      filter: DurationColumnFilter,
      hide: true,
    },
    {
      colId: 'seeding_time_raw',
      field: 'seeding_time',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.seeding_time_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'seeding_time_limit',
      field: 'seeding_time_limit',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.seeding_time_limit'),
      width: 155,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.timeLimit,
      filter: TimeLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'seeding_time_limit_raw',
      field: 'seeding_time_limit',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.seeding_time_limit_raw',
      ),
      width: 155,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'time_active',
      field: 'time_active',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.time_active'),
      width: 200,
      valueFormatter: (params: ValueFormatterParams<Torrent, number>) =>
        uiFormatService.durationSeconds(params, 2),
      filter: DurationColumnFilter,
      hide: true,
    },
    {
      colId: 'time_active_raw',
      field: 'time_active',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.time_active_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'last_activity',
      field: 'last_activity',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.last_activity'),
      width: 185,
      valueFormatter: uiFormatService.localTimestamp,
      filter: DatepickerRangeFilter,
      filterParams: {
        getMinDate: () => minTorrentDate(torrentStoreService.torrentsArray(), 'last_activity'),
        getMaxDate: () => maxTorrentDate(torrentStoreService.torrentsArray(), 'last_activity'),
      } satisfies Partial<DatepickerRangeFilterParams>,
      cellClass: 'tabular-nums',
      hide: true,
    },
    {
      colId: 'seen_complete',
      field: 'seen_complete',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.seen_complete'),
      width: 185,
      valueFormatter: uiFormatService.localTimestamp,
      filter: DatepickerRangeFilter,
      filterParams: {
        getMinDate: () => minTorrentDate(torrentStoreService.torrentsArray(), 'seen_complete'),
        getMaxDate: () => maxTorrentDate(torrentStoreService.torrentsArray(), 'seen_complete'),
      } satisfies Partial<DatepickerRangeFilterParams>,
      cellClass: 'tabular-nums',
      hide: true,
    },
    {
      colId: 'completion_on',
      field: 'completion_on',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.completion_on'),
      width: 165,
      valueFormatter: uiFormatService.localTimestamp,
      filter: DatepickerRangeFilter,
      filterParams: {
        getMinDate: () => minTorrentDate(torrentStoreService.torrentsArray(), 'completion_on'),
        getMaxDate: () => maxTorrentDate(torrentStoreService.torrentsArray(), 'completion_on'),
      } satisfies Partial<DatepickerRangeFilterParams>,
      cellClass: 'tabular-nums',
      hide: true,
    },
    {
      colId: 'num_seeds',
      field: 'num_seeds',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.num_seeds'),
      width: 100,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'num_leechs',
      field: 'num_leechs',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.num_leechs'),
      width: 120,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'num_complete',
      field: 'num_complete',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.num_complete'),
      width: 125,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'num_incomplete',
      field: 'num_incomplete',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.num_incomplete'),
      width: 140,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'priority',
      field: 'priority',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.priority'),
      width: 130,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'auto_tmm',
      field: 'auto_tmm',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.auto_tmm'),
      width: 150,
      cellRenderer: 'agCheckboxCellRenderer',
      filter: BooleanColumnFilter,
      editable: false,
      hide: true,
    },
    {
      colId: 'seq_dl',
      field: 'seq_dl',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.seq_dl'),
      width: 225,
      cellRenderer: 'agCheckboxCellRenderer',
      filter: BooleanColumnFilter,
      editable: false,
      hide: true,
    },
    {
      colId: 'force_start',
      field: 'force_start',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.force_start'),
      width: 155,
      cellRenderer: 'agCheckboxCellRenderer',
      filter: BooleanColumnFilter,
      editable: false,
      hide: true,
    },
    {
      colId: 'super_seeding',
      field: 'super_seeding',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.super_seeding'),
      width: 180,
      cellRenderer: 'agCheckboxCellRenderer',
      filter: BooleanColumnFilter,
      editable: false,
      hide: true,
    },
    {
      colId: 'f_l_piece_prio',
      field: 'f_l_piece_prio',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.f_l_piece_prio'),
      width: 255,
      cellRenderer: 'agCheckboxCellRenderer',
      filter: BooleanColumnFilter,
      editable: false,
      hide: true,
    },
    {
      colId: 'availability',
      field: 'availability',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.availability'),
      width: 200,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'max_seeding_time',
      field: 'max_seeding_time',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.max_seeding_time'),
      width: 230,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.timeLimit,
      filter: TimeLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'max_seeding_time_raw',
      field: 'max_seeding_time',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.max_seeding_time_raw'),
      width: 150,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'max_inactive_seeding_time',
      field: 'max_inactive_seeding_time',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.max_inactive_seeding_time',
      ),
      width: 285,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.timeLimit,
      filter: TimeLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'max_inactive_seeding_time_raw',
      field: 'max_inactive_seeding_time',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.max_inactive_seeding_time_raw',
      ),
      width: 180,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'inactive_seeding_time_limit',
      field: 'inactive_seeding_time_limit',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.inactive_seeding_time_limit',
      ),
      width: 255,
      cellClass: 'tabular-nums',
      valueFormatter: uiFormatService.timeLimit,
      filter: TimeLimitColumnFilter,
      hide: true,
    },
    {
      colId: 'inactive_seeding_time_limit_raw',
      field: 'inactive_seeding_time_limit',
      headerName: translateService.instant(
        'pages.main.grid.grid-lib.col-def.inactive_seeding_time_limit_raw',
      ),
      width: 180,
      cellClass: 'tabular-nums',
      filter: NumberColumnFilter,
      hide: true,
    },
    {
      colId: 'content_path',
      field: 'content_path',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.content_path'),
      width: 1070,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'save_path',
      field: 'save_path',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.save_path'),
      width: 365,
      filter: TextColumnFilter,
    },
    {
      colId: 'download_path',
      field: 'download_path',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.download_path'),
      width: 360,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'magnet_uri',
      field: 'magnet_uri',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.magnet_uri'),
      width: 1010,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'infohash_v1',
      field: 'infohash_v1',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.infohash_v1'),
      width: 340,
      cellRenderer: CodeCellRenderer,
      filter: TextColumnFilter,
      hide: true,
    },
    {
      colId: 'infohash_v2',
      field: 'infohash_v2',
      headerName: translateService.instant('pages.main.grid.grid-lib.col-def.infohash_v2'),
      width: 340,
      cellRenderer: CodeCellRenderer,
      filter: TextColumnFilter,
      hide: true,
    },
  ];
}

export function getGridOptions(
  contextMenuService: ContextMenuService,
  selectionStore: SelectionStoreService,
  filterService: FilterService,
  gridStateService: GridStateService,
  gridContextMenuService: GridContextMenuService,
  uiFormatService: UiFormatService,
  translateService: TranslateService,
  torrentStoreService: TorrentStoreService,
  opts: {
    getHasLoadedInitialState: () => boolean;
    getIsRestoringGridState: () => boolean;
    setIsRestoringGridState: (v: boolean) => void;
    setHasLoadedInitialState: (v: boolean) => void;
    queueSave: () => void;
    onSorted: (colId: string, sort: 'asc' | 'desc' | null, columnState: ColumnState[]) => void;
    updateInViewCount: () => void;
    deselectHiddenRows: () => void;
    getLatestFilters: () => typeof GRID_FILTER_INITIAL.external;
    getNote: (hash: string) => string;
    /** Puts the headings of the groups among the rows. */
    postSortRows: (params: PostSortRowsParams<Torrent>) => void;
    getIsApplyingFilterFromService: () => boolean;
    setIsApplyingFilterFromService: (v: boolean) => void;
    handleCellRightClick: (e: CellContextMenuEvent<Torrent>) => void;
    handleRowDoubleClick: (e: RowDoubleClickedEvent<Torrent>) => void;
    handleRowClick: (e: RowClickedEvent<Torrent>) => void;
    /** Touch: a tap opens the details or toggles the row, so the grid does not select on click. */
    isTouch: boolean;
    onApiReady: (api: GridApi<Torrent>) => void;
    getIsProgrammaticSelection: () => boolean;
    applyDbSettings: () => Promise<void>;
    handleCellValueChanged: (e: CellValueChangedEvent<Torrent>) => void;
    onCellEditingStarted: () => void;
    onCellEditingStopped: () => void;
    openColumnPanel: () => void;
  },
): GridOptions<Torrent> {
  return {
    ...sharedGridOptions(translateService),
    pagination: true,
    animateRows: true,
    paginationPageSizeSelector: [50, 100, 500, 1000],
    paginationPageSize: 50,
    gridId: 'torrent-list',
    context: {
      getSearch: () => opts.getLatestFilters().search,
      getNote: opts.getNote,
    } satisfies TorrentGridContext,
    columnDefs: getGridColDefs(uiFormatService, translateService, torrentStoreService),
    getRowId: (params: GetRowIdParams<Torrent>) => params.data.hash,
    isFullWidthRow: ({ rowNode }) => isGroupRow(rowNode.data),
    fullWidthCellRenderer: GroupRowRenderer,
    alwaysPassFilter: (node) => isGroupRow(node.data),
    postSortRows: opts.postSortRows,
    rowClassRules: {
      [GRID_ROW_MUTED_CLASS]: (params: RowClassParams<Torrent>): boolean =>
        params.data?.state === 'pausedDL' ||
        params.data?.state === 'pausedUP' ||
        params.data?.state === 'stoppedDL' ||
        params.data?.state === 'stoppedUP',

      'text-danger bg-danger-subtle': (params: RowClassParams<Torrent>): boolean =>
        params.data?.state === 'error',
    },
    rowSelection: {
      mode: 'multiRow',
      checkboxes: false,
      headerCheckbox: false,
      enableClickSelection: opts.isTouch ? false : 'enableSelection',
      // Ctrl+A: only the rows that the filters show.
      selectAll: 'filtered',
      isRowSelectable: (node) => !isGroupRow(node.data),
    },
    overlayComponentSelector: (params: IOverlayParams<Torrent>) => {
      switch (params.overlayType) {
        case 'loading':
          return {
            component: LoadingOverlay,
            params: {
              title: translateService.instant(
                'pages.main.grid.grid-lib.grid-options.overlay.loading.title',
              ),
              message: translateService.instant(
                'pages.main.grid.grid-lib.grid-options.overlay.loading.message',
              ),
            },
          };

        case 'noRows':
          return {
            component: NoRowOverlay,
            params: {
              message: translateService.instant(
                'pages.main.grid.grid-lib.grid-options.overlay.no-rows.message',
              ),
            },
          };

        case 'noMatchingRows':
          return {
            component: NoRowOverlay,
            params: {
              message: translateService.instant(
                'pages.main.grid.grid-lib.grid-options.overlay.no-matching-rows.message',
              ),
            },
          };

        default:
          return undefined;
      }
    },

    onGridReady: (e: GridReadyEvent<Torrent>) => {
      opts.onApiReady(e.api);

      void (async () => {
        opts.setIsRestoringGridState(true);
        try {
          await gridStateService.restore(e.api);
          await opts.applyDbSettings();

          filterService.setColumnModel(e.api.getFilterModel());
          e.api.onFilterChanged();

          opts.updateInViewCount();
        } finally {
          setTimeout(() => {
            opts.setIsRestoringGridState(false);
            opts.setHasLoadedInitialState(true);
          }, 0);
        }
      })();
    },

    onFilterChanged: (e) => {
      const isRestoring = opts.getIsRestoringGridState();
      const isApplying = opts.getIsApplyingFilterFromService();

      if (!isRestoring && !isApplying) {
        filterService.setColumnModel(e.api.getFilterModel());
        opts.queueSave();
      }

      opts.updateInViewCount();
    },

    onColumnResized: (e) => {
      if (e.finished) opts.queueSave();
    },
    onColumnMoved: opts.queueSave,
    onColumnPinned: opts.queueSave,
    onColumnVisible: opts.queueSave,
    onSortChanged: (e) => {
      opts.queueSave();
      if (opts.getIsRestoringGridState()) return;
      // The first sorted column is the one the cards view can follow.
      const [primary] = e.api
        .getColumnState()
        .filter((column) => column.sort)
        .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
      if (primary)
        opts.onSorted(primary.colId, primary.sort ?? null, gridStateService.columnState(e.api));
    },
    onRowDataUpdated: opts.updateInViewCount,
    // After filter changes and after data updates that move a row out of the filter.
    onModelUpdated: opts.deselectHiddenRows,
    onFirstDataRendered: opts.updateInViewCount,

    isExternalFilterPresent: () => hasExternalFilter(opts.getLatestFilters()),

    doesExternalFilterPass: (node) =>
      !node.data || matchesExternalFilters(node.data, opts.getLatestFilters()),

    onCellContextMenu: (e: CellContextMenuEvent<Torrent>) => opts.handleCellRightClick(e),
    onRowDoubleClicked: (e: RowDoubleClickedEvent<Torrent>) => opts.handleRowDoubleClick(e),
    onRowClicked: (e: RowClickedEvent<Torrent>) => opts.handleRowClick(e),
    onCellValueChanged: (e: CellValueChangedEvent<Torrent>) => opts.handleCellValueChanged(e),
    onCellEditingStarted: () => opts.onCellEditingStarted(),
    onCellEditingStopped: () => opts.onCellEditingStopped(),
    onSelectionChanged: (ev: SelectionChangedEvent<Torrent>) => {
      if (opts.getIsProgrammaticSelection()) {
        return;
      }
      selectionStore.set(ev.api.getSelectedRows() ?? []);
    },

    onColumnHeaderContextMenu: (e: ColumnHeaderContextMenuEvent<Torrent>) => {
      // On touch a long press opens the menu (Grid.onLongPress), as not every browser raises this.
      if (opts.isTouch) return;
      openHeaderMenu(contextMenuService, gridContextMenuService, e, opts.openColumnPanel);
    },
  };
}
