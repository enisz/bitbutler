import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import { BbNoteIcon } from '../../../../../components/bb-note-icon/bb-note-icon';
import { Torrent } from '../../../../../models/torrent.model';

/** The icon of a torrent with a note. */
@Component({
  selector: 'app-note-cell-renderer',
  imports: [BbNoteIcon],
  template: `<app-bb-note-icon [hash]="hash()" />`,
  styles: `
    :host {
      display: flex;
      justify-content: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoteCellRenderer implements ICellRendererAngularComp {
  protected readonly hash = signal('');

  agInit(params: ICellRendererParams<Torrent, string>): void {
    this.refresh(params);
  }

  refresh(params: ICellRendererParams<Torrent, string>): boolean {
    this.hash.set(params.data?.hash ?? '');
    return true;
  }
}

/** Most torrents have no note, and their cells need no component. */
export const noteSelector: ColDef<Torrent, string>['cellRendererSelector'] = (params) =>
  params.value ? { component: NoteCellRenderer } : undefined;
