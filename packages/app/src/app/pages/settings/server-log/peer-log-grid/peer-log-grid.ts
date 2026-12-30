import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef } from 'ag-grid-community';
import {
  SetColumnFilter,
  SetColumnFilterParams,
} from '../../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../../components/column-filters/text-column-filter/text-column-filter';
import { GridRowNavigationDirective } from '../../../../directives/grid-row-navigation';
import { QbLogPeerEntry } from '../../../../models/qbittorrent.model';
import { PeerLogGridSettingsService } from '../../../../services/peer-log-grid.settings.service';
import { LogGrid } from '../log-grid/log-grid';
import { PEER_EVENTS, peerEvent } from '../peer-log/peer-log.model';

const COL = 'pages.settings.tab.server-log.peers.col';

@Component({
  selector: 'app-peer-log-grid',
  imports: [AgGridAngular, GridRowNavigationDirective],
  templateUrl: '../log-grid/log-grid.html',
  styleUrl: '../log-grid/log-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeerLogGrid extends LogGrid<QbLogPeerEntry> {
  protected readonly settingsService = inject(PeerLogGridSettingsService);
  public readonly gridOptions = this.baseOptions;

  private readonly eventItems = computed(() => {
    this.lang();
    const blocked = this.entries().filter((entry) => entry.blocked).length;
    const counts = { blocked, banned: this.entries().length - blocked };
    return PEER_EVENTS.filter(({ id }) => counts[id] > 0).map(({ id, labelKey }) => ({
      key: id,
      label: this.translateService.instant(labelKey) as string,
      count: counts[id],
    }));
  });

  protected textOf(entry: QbLogPeerEntry): string {
    return entry.ip;
  }

  protected buildOwnColDefs(): ColDef<QbLogPeerEntry>[] {
    return [
      {
        colId: 'ip',
        field: 'ip',
        ...this.header(`${COL}.ip`),
        initialWidth: 230,
        cellClass: 'tabular-nums',
        filter: TextColumnFilter,
      },
      {
        colId: 'event',
        field: 'blocked',
        ...this.header(`${COL}.event`),
        initialWidth: 150,
        // Text, or the grid shows a checkbox for a boolean.
        cellDataType: 'text',
        // Only the word has a color: with the whole row colored, all of the list would be.
        cellClassRules: {
          'text-warning-emphasis': ({ data }) => data?.blocked === true,
          'text-danger': ({ data }) => data?.blocked === false,
        },
        filter: SetColumnFilter,
        filterValueGetter: ({ data }) => (data ? peerEvent(data).id : null),
        filterParams: {
          getItems: () => this.eventItems(),
        } satisfies Partial<SetColumnFilterParams>,
        valueFormatter: ({ data }) =>
          data ? this.translateService.instant(peerEvent(data).labelKey) : '',
      },
      {
        colId: 'reason',
        field: 'reason',
        ...this.header(`${COL}.reason`),
        initialFlex: 1,
        minWidth: 160,
        filter: TextColumnFilter,
      },
    ];
  }
}
