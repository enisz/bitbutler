import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { LABEL_COLORS, LabelColor } from '../../models/label-color.model';

/** The colors to choose from, as part of a menu. */
@Component({
  selector: 'app-label-color-picker',
  imports: [FontAwesomeModule, TranslatePipe],
  template: `
    <div class="bb-colors__title">{{ 'components.label-color.title' | translate }}</div>
    <div
      class="bb-colors__grid"
      role="group"
      [attr.aria-label]="'components.label-color.title' | translate"
    >
      @for (color of colors; track color) {
        <button
          type="button"
          class="bb-colors__swatch"
          role="menuitemradio"
          [attr.data-testid]="'color-' + color"
          [attr.data-label-color]="color"
          [attr.aria-checked]="color === selected()"
          [attr.aria-label]="'components.label-color.color.' + color | translate"
          [title]="'components.label-color.color.' + color | translate"
          (click)="picked.emit(color)"
        >
          @if (color === selected()) {
            <fa-icon [icon]="icons.faCheck"></fa-icon>
          }
        </button>
      }
    </div>
  `,
  styleUrl: './label-color-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.bb-colors--touch]': 'touch()' },
})
export class LabelColorPicker {
  readonly selected = input<LabelColor | null>(null);
  /** Bigger, for fingers. */
  readonly touch = input(false);
  readonly picked = output<LabelColor>();

  protected readonly colors = LABEL_COLORS;
  protected readonly icons = { faCheck };
}
