import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridOptions } from 'ag-grid-community';
import { NumberColumnFilter } from '../../../../components/column-filters/number-column-filter/number-column-filter';
import {
  SetColumnFilter,
  SetColumnFilterParams,
} from '../../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../../components/column-filters/text-column-filter/text-column-filter';
import { GridRowNavigationDirective } from '../../../../directives/grid-row-navigation';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { ServerLogGridSettingsService } from '../../../../services/server-log-grid.settings.service';
import { LogGrid } from '../log-grid/log-grid';
import { LOG_LEVELS, logLevel } from '../server-log.model';

const COL = 'pages.settings.tab.server-log.col';

@Component({
  selector: 'app-server-log-grid',
  imports: [AgGridAngular, GridRowNavigationDirective],
  templateUrl: '../log-grid/log-grid.html',
  styleUrl: '../log-grid/log-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLogGrid extends LogGrid<QbLogEntry> {
  protected readonly settingsService = inject(ServerLogGridSettingsService);

  public readonly gridOptions: GridOptions<QbLogEntry> = {
    ...this.baseOptions,
    rowClassRules: {
      'text-info-emphasis bg-info-subtle': ({ data }) => data?.type === QbLogMessageType.Info,
      'text-warning-emphasis bg-warning-subtle': ({ data }) =>
        data?.type === QbLogMessageType.Warning,
      'text-danger bg-danger-subtle': ({ data }) => data?.type === QbLogMessageType.Critical,
    },
  };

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

  protected textOf(entry: QbLogEntry): string {
    return entry.message;
  }

  protected buildOwnColDefs(): ColDef<QbLogEntry>[] {
    return [
      {
        colId: 'type',
        field: 'type',
        ...this.header(`${COL}.type`),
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
        ...this.header(`${COL}.type_raw`),
        initialWidth: 120,
        initialHide: true,
        cellClass: 'tabular-nums',
        filter: NumberColumnFilter,
      },
      {
        colId: 'message',
        field: 'message',
        ...this.header(`${COL}.message`),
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
