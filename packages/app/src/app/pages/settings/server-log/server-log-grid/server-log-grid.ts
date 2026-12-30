import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridOptions, GridReadyEvent } from 'ag-grid-community';
import { TimeagoFormatter } from 'ngx-timeago';
import { interval, map, startWith } from 'rxjs';
import { GRID_DARK_THEME, GRID_LIGHT_THEME } from '../../../../app.const';
import {
  DatepickerRangeFilter,
  DatepickerRangeFilterParams,
} from '../../../../components/column-filters/datepicker-range-filter/datepicker-range-filter';
import { DurationColumnFilter } from '../../../../components/column-filters/duration-column-filter/duration-column-filter';
import { NumberColumnFilter } from '../../../../components/column-filters/number-column-filter/number-column-filter';
import {
  SetColumnFilter,
  SetColumnFilterParams,
} from '../../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../../components/column-filters/text-column-filter/text-column-filter';
import { GridRowNavigationDirective } from '../../../../directives/grid-row-navigation';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { DateFormatService } from '../../../../services/date-format.service';
import { ServerLogGridSettingsService } from '../../../../services/server-log-grid.settings.service';
import { ThemeService } from '../../../../services/theme.service';
import { GridColumns } from '../../../../utils/grid-columns';
import { sharedGridOptions } from '../../../../utils/shared-grid-options';
import { NoRowOverlay } from '../../../main/grid/overlays/no-row-overlay/no-row-overlay';
import { LOG_LEVELS, logLevel } from '../server-log.model';

const AGE_REFRESH_MS = 30_000;

@Component({
  selector: 'app-server-log-grid',
  imports: [AgGridAngular, GridRowNavigationDirective],
  templateUrl: './server-log-grid.html',
  styleUrl: './server-log-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLogGrid {
  public readonly entries = input.required<QbLogEntry[]>();
  public readonly copyMessage = output<string>();

  private readonly translateService = inject(TranslateService);
  private readonly dateFormat = inject(DateFormatService);
  private readonly timeago = inject(TimeagoFormatter);

  protected readonly mode = inject(ThemeService).effectiveMode;
  protected readonly dark = GRID_DARK_THEME;
  protected readonly light = GRID_LIGHT_THEME;
  protected readonly rowData = signal<QbLogEntry[]>([]);

  private readonly lang = toSignal(
    this.translateService.onLangChange.pipe(
      map((event) => event.lang),
      startWith(this.translateService.getCurrentLang()),
    ),
  );
  // The settings pages stay mounted while the language or the date format changes on another.
  public readonly colDefs = computed(() => {
    this.lang();
    this.dateFormat.resolved();
    return this.buildColDefs();
  });

  /** The levels that occur in the log, from the least to the most severe. */
  private readonly levelItems = computed(() => {
    this.lang();
    const counts = new Map<string, number>();
    for (const { type } of this.entries()) {
      const { id } = logLevel(type);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return LOG_LEVELS.filter(({ id }) => counts.has(id)).map(({ id, labelKey }) => ({
      key: id,
      label: this.translateService.instant(labelKey) as string,
      count: counts.get(id) ?? 0,
    }));
  });

  private api: GridApi<QbLogEntry> | null = null;
  private readonly columns = new GridColumns<QbLogEntry>(inject(ServerLogGridSettingsService));
  /** The top row before an update, when the list is scrolled down: it is put back there after. */
  private anchorId: string | null = null;

  public readonly gridOptions: GridOptions<QbLogEntry> = {
    ...sharedGridOptions(this.translateService),
    ...this.columns.options,
    getRowId: ({ data }) => String(data.id),
    // Selects like the torrent list.
    rowSelection: {
      mode: 'multiRow',
      checkboxes: false,
      headerCheckbox: false,
      enableClickSelection: 'enableSelection',
    },
    rowClassRules: {
      'text-info-emphasis bg-info-subtle': ({ data }) => data?.type === QbLogMessageType.Info,
      'text-warning-emphasis bg-warning-subtle': ({ data }) =>
        data?.type === QbLogMessageType.Warning,
      'text-danger bg-danger-subtle': ({ data }) => data?.type === QbLogMessageType.Critical,
    },
    onRowClicked: ({ data, event }) => {
      const { ctrlKey, metaKey, shiftKey } = (event ?? {}) as Partial<MouseEvent>;
      // With a modifier the click only extends the selection; Enter copies it.
      if (data && !ctrlKey && !metaKey && !shiftKey) this.copyMessage.emit(data.message);
    },
    overlayComponentSelector: () => ({
      component: NoRowOverlay,
      params: {
        message: this.translateService.instant('pages.settings.tab.server-log.no-matches'),
      },
    }),
    // A row stays selected after a filter hides it, but Enter must only copy what is visible.
    onModelUpdated: ({ api }) => {
      const nodes = api.getSelectedNodes().filter((node) => node.rowIndex == null);
      if (nodes.length > 0) api.setNodesSelected({ nodes, newValue: false });
    },
    onRowDataUpdated: ({ api }) => {
      const node = this.anchorId === null ? undefined : api.getRowNode(this.anchorId);
      this.anchorId = null;
      if (node) api.ensureNodeVisible(node, 'top');
    },
  };

  constructor() {
    effect(() => {
      const entries = this.entries();
      untracked(() => {
        this.anchorId = this.topRowId();
        this.rowData.set(entries);
      });
    });

    interval(AGE_REFRESH_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.api?.refreshCells({ columns: ['age'], force: true });
        // The rows grow older, so another set of them may pass now.
        if (this.api?.getColumnFilterModel('age')) this.api.onFilterChanged();
      });

    inject(DestroyRef).onDestroy(() => (this.api = null));
  }

  public onGridReady(e: GridReadyEvent<QbLogEntry>): void {
    this.api = e.api;
    void this.columns.restore(e.api);
  }

  /** The messages of the selected rows, one per line, in the order of the list. */
  protected copySelected(): void {
    const nodes = this.api?.getSelectedNodes() ?? [];
    const messages = nodes
      .sort((a, b) => (a.rowIndex ?? 0) - (b.rowIndex ?? 0))
      .flatMap(({ data }) => (data ? [data.message] : []));
    if (messages.length > 0) this.copyMessage.emit(messages.join('\n'));
  }

  private topRowId(): string | null {
    if (!this.api) return null;
    const { top } = this.api.getVerticalPixelRange();
    if (top <= 0) return null;
    // The first "displayed" row is one of those rendered ahead, above the visible area.
    let index = this.api.getFirstDisplayedRowIndex();
    let node = this.api.getDisplayedRowAtIndex(index);
    while (node && (node.rowTop ?? 0) + (node.rowHeight ?? 0) <= top) {
      node = this.api.getDisplayedRowAtIndex(++index);
    }
    return node?.id ?? null;
  }

  private dateOf(entry: QbLogEntry | undefined): Date | null {
    return entry ? new Date(entry.timestamp * 1000) : null;
  }

  // The initial* properties leave the user's own widths and columns alone when this is rebuilt.
  private buildColDefs(): ColDef<QbLogEntry>[] {
    const header = (id: string): Pick<ColDef<QbLogEntry>, 'headerName'> => ({
      headerName: this.translateService.instant(`pages.settings.tab.server-log.col.${id}`),
    });
    // Entries of the same second keep their order.
    const byId: ColDef<QbLogEntry>['comparator'] = (_a, _b, nodeA, nodeB) =>
      (nodeA.data?.id ?? 0) - (nodeB.data?.id ?? 0);

    return [
      {
        colId: 'timestamp',
        field: 'timestamp',
        ...header('timestamp'),
        initialWidth: 170,
        initialSort: 'desc',
        cellClass: 'tabular-nums',
        filter: DatepickerRangeFilter,
        filterParams: {
          getMinDate: () => this.dateOf(this.entries().at(-1)),
          getMaxDate: () => this.dateOf(this.entries()[0]),
        } satisfies Partial<DatepickerRangeFilterParams>,
        comparator: byId,
        valueFormatter: ({ value }) => this.dateFormat.format(value),
      },
      {
        colId: 'age',
        field: 'timestamp',
        ...header('age'),
        initialWidth: 210,
        filter: DurationColumnFilter,
        filterValueGetter: ({ data }) =>
          data ? Math.max(0, Math.floor(Date.now() / 1000) - data.timestamp) : null,
        comparator: byId,
        valueFormatter: ({ value }) => (value ? this.timeago.format(value * 1000) : ''),
      },
      {
        colId: 'type',
        field: 'type',
        ...header('type'),
        initialWidth: 140,
        filter: SetColumnFilter,
        filterValueGetter: ({ data }) => (data ? logLevel(data.type).id : null),
        filterParams: {
          getItems: () => this.levelItems(),
        } satisfies Partial<SetColumnFilterParams>,
        valueFormatter: ({ value }) => this.translateService.instant(logLevel(value).labelKey),
      },
      {
        colId: 'type_raw',
        field: 'type',
        ...header('type_raw'),
        initialWidth: 120,
        initialHide: true,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
      },
      {
        colId: 'message',
        field: 'message',
        ...header('message'),
        initialFlex: 1,
        minWidth: 240,
        cellClass: 'bb-log-message-cell',
        filter: TextColumnFilter,
        wrapText: true,
        autoHeight: true,
      },
    ];
  }
}
