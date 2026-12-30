import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import { BbHighlight } from '../../../../../components/bb-highlight/bb-highlight';
import { BbNoteIcon } from '../../../../../components/bb-note-icon/bb-note-icon';
import { Torrent } from '../../../../../models/torrent.model';
import { FilterService } from '../../../../../services/filter.service';
import {
  TorrentGridContext,
  highlightSelector,
} from '../highlight-cell-renderer/highlight-cell-renderer';

/** The name of a torrent with a note. */
@Component({
  selector: 'app-name-cell-renderer',
  imports: [BbHighlight, BbNoteIcon],
  template: `<span class="bb-name-cell__text" #name
      ><app-bb-highlight [text]="text()" [query]="search()" /></span
    ><app-bb-note-icon [hash]="hash()" />`,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .bb-name-cell__text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameCellRenderer implements ICellRendererAngularComp {
  private readonly filterService = inject(FilterService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly name = viewChild.required<ElementRef<HTMLElement>>('name');

  protected readonly text = signal('');
  protected readonly hash = signal('');
  protected readonly search = computed(() => this.filterService.external().search);

  agInit(params: ICellRendererParams<Torrent, string>): void {
    this.refresh(params);
  }

  refresh(params: ICellRendererParams<Torrent, string>): boolean {
    this.text.set(params.value ?? '');
    this.hash.set(params.data?.hash ?? '');
    if (params.value) params.setTooltip(params.value, () => this.showsNameTooltip());
    return true;
  }

  /** Only while the name is cut off, and not together with the tooltip of the note. */
  private showsNameTooltip(): boolean {
    const name = this.name().nativeElement;
    return (
      name.scrollWidth > name.clientWidth &&
      !this.host.nativeElement.querySelector('.bb-note-icon:hover')
    );
  }
}

/** A note needs a component; the other names stay as cheap as the grid can make them. */
export const nameSelector: ColDef<Torrent>['cellRendererSelector'] = (params) =>
  (params.context as TorrentGridContext | undefined)?.hasNote(params.data?.hash ?? '')
    ? { component: NameCellRenderer }
    : highlightSelector!(params);
