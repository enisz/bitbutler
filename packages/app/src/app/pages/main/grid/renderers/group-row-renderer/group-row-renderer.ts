import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import type { ICellRendererParams } from 'ag-grid-community';
import { Torrent } from '../../../../../models/torrent.model';
import { TorrentGroupHeader } from '../../../torrent-group-header/torrent-group-header';
import { GridGroupsService, groupKeyOfRow } from '../../grid-groups.service';

/** The heading of a group, across all columns. */
@Component({
  selector: 'app-group-row-renderer',
  imports: [TorrentGroupHeader],
  template: `
    @if (group(); as shown) {
      <app-torrent-group-header [group]="shown" (toggled)="groups.toggle(shown.key)" />
    }
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupRowRenderer implements ICellRendererAngularComp {
  protected readonly groups = inject(GridGroupsService);
  private readonly key = signal<string | null>(null);
  protected readonly group = computed(() => this.groups.groups().get(this.key() ?? ''));

  agInit(params: ICellRendererParams<Torrent>): void {
    this.refresh(params);
  }

  refresh(params: ICellRendererParams<Torrent>): boolean {
    this.key.set(groupKeyOfRow(params.data));
    return true;
  }
}
