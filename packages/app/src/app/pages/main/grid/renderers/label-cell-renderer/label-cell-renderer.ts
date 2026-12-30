import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import { BbTooltip } from '../../../../../directives/bb-tooltip';
import { LabelKind } from '../../../../../models/label-color.model';
import { Torrent } from '../../../../../models/torrent.model';
import { LabelColorsService } from '../../../../../services/label-colors.service';
import { splitTags } from '../../../../../utils/split-tags';

/** The category or the tags of a torrent as badges, in the colors the user gave them. */
@Component({
  selector: 'app-label-cell-renderer',
  imports: [BbTooltip],
  template: `
    <span class="bb-labels" [bbTooltip]="names().join(', ')" overflowOnly>
      @for (name of names(); track name) {
        <span class="bb-label-chip" [attr.data-label-color]="labelColors.of(kind(), name)">{{
          name
        }}</span>
      }
    </span>
  `,
  styles: `
    :host,
    .bb-labels {
      display: flex;
      align-items: center;
      height: 100%;
      min-width: 0;
    }

    .bb-labels {
      gap: 5px;
      overflow: hidden;
    }

    .bb-label-chip {
      flex: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabelCellRenderer implements ICellRendererAngularComp {
  protected readonly labelColors = inject(LabelColorsService);
  protected readonly kind = signal<LabelKind>('tag');
  private readonly value = signal('');
  protected readonly names = computed(() =>
    this.kind() === 'tag' ? splitTags(this.value()) : [this.value()],
  );

  agInit(params: ICellRendererParams<Torrent, string> & { kind: LabelKind }): void {
    this.kind.set(params.kind);
    this.refresh(params);
  }

  refresh(params: ICellRendererParams<Torrent, string>): boolean {
    this.value.set(params.value ?? '');
    return true;
  }
}

/** An empty cell needs no component. */
export const labelSelector =
  (kind: LabelKind): ColDef<Torrent, string>['cellRendererSelector'] =>
  (params) =>
    params.value ? { component: LabelCellRenderer, params: { kind } } : undefined;
