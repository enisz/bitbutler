import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { highlightParts } from '../../utils/highlight';

/** A text with the searched part marked. */
@Component({
  selector: 'app-bb-highlight',
  template: `@for (part of parts(); track $index) {
    @if (part.match) {
      <mark class="bb-highlight">{{ part.text }}</mark>
    } @else {
      <ng-container>{{ part.text }}</ng-container>
    }
  }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbHighlight {
  readonly text = input<string | null | undefined>('');
  readonly query = input('');

  protected readonly parts = computed(() => highlightParts(this.text() ?? '', this.query()));
}
