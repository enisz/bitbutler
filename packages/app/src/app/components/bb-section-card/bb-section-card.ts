import { ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { isNarrow, observeWidth } from '../../utils/observe-width';

let nextId = 0;

/** Below this width the card keeps its frame but tightens its inner padding. */
const NARROW_BELOW = 480;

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
    '[class.bb-section-card--narrow]': 'narrow()',
  },
})
export class BbSectionCard {
  public readonly title = input.required<string>();

  protected readonly narrow = isNarrow(observeWidth(inject(ElementRef)), NARROW_BELOW);

  protected readonly titleId = `bb-section-card-title-${nextId++}`;
}
