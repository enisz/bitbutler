import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Piece, runsPath } from '../../utils/pieces';

/** Which pieces of a torrent are there, from the first to the last, in the color of the text. */
@Component({
  selector: 'app-bb-piece-bar',
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + pieces().length + ' 1'"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path [attr.d]="have()" />
      <path class="bb-piece-bar__downloading" [attr.d]="downloading()" />
    </svg>
  `,
  styleUrl: './bb-piece-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbPieceBar {
  readonly pieces = input.required<readonly number[]>();

  protected readonly have = computed(() => runsPath(this.pieces(), Piece.Have));
  protected readonly downloading = computed(() => runsPath(this.pieces(), Piece.Downloading));
}
