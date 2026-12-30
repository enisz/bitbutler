import { ChangeDetectionStrategy, Component, Signal, inject, input } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbPieceMap } from '../../components/bb-piece-map/bb-piece-map';
import { BbProgressVariant } from '../../components/bb-progress/bb-progress.types';
import { PieceFile } from '../../utils/pieces';

/** What the opener has about the pieces of a torrent; it follows the download. */
export interface PieceMapSource {
  states: Signal<readonly number[]>;
  files: Signal<readonly PieceFile[]>;
  variant: Signal<BbProgressVariant>;
}

/** The map of the pieces as a window. On a phone it is a sheet in the torrent details instead. */
@Component({
  selector: 'app-piece-map',
  imports: [BbPieceMap, TranslatePipe],
  template: `
    <!-- ngbAutofocus: the dialog opens with the header focused. Tab and Escape work from there. -->
    <div class="modal-header bb-modal-header" ngbAutofocus tabindex="-1">
      <div class="bb-modal-header__text">
        <h5 class="modal-title">{{ 'components.piece-map.title' | translate }}</h5>
        <div class="small text-body-secondary mt-1">{{ name() }}</div>
      </div>
      <button
        type="button"
        class="btn-close"
        [attr.aria-label]="'general.button.close' | translate"
        (click)="activeModal.dismiss()"
      ></button>
    </div>
    <div class="modal-body">
      @if (source(); as pieces) {
        <app-bb-piece-map
          [states]="pieces.states()"
          [files]="pieces.files()"
          [variant]="pieces.variant()"
        />
      }
    </div>
  `,
  styles: `
    .modal-header:focus {
      outline: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PieceMap {
  readonly name = input('');
  readonly source = input<PieceMapSource | null>(null);

  protected readonly activeModal = inject(NgbActiveModal);
}
