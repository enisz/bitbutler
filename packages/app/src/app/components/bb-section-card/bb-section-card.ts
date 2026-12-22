import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { isNarrow, observeWidth } from '../../utils/observe-width';

let nextId = 0;

/** Below this width the card is drawn as a flat section: title only, no frame or inner padding. */
const FLAT_BELOW = 480;

/**
 * A titled group of related controls: header band with the title, then the body.
 *
 * Content projection slots:
 * - default: the body
 * - `[bbCardTitleExtra]`: inline next to the title, e.g. a help popover
 * - `[bbCardAction]`: right side of the header, e.g. a tag or a button
 *
 * Styling hooks, set on the host: `--bb-section-card-border` and `--bb-section-card-title`.
 */
@Component({
  selector: 'app-bb-section-card',
  templateUrl: './bb-section-card.html',
  styleUrl: './bb-section-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'group',
    '[attr.aria-labelledby]': 'titleId',
    '[class.bb-section-card--flat]': 'flat()',
  },
})
export class BbSectionCard {
  public readonly title = input.required<string>();

  protected readonly flat = isNarrow(observeWidth(inject(ElementRef)), FLAT_BELOW);

  protected readonly titleId = `bb-section-card-title-${nextId++}`;
}
