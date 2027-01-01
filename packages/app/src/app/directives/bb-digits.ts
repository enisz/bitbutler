import { Directive, input } from '@angular/core';

/**
 * Keeps everything but digits out of a number field, typed or pasted: no sign, so no negative
 * value either. `decimal` lets a decimal separator through.
 */
@Directive({
  selector: 'input[bbDigits]',
  host: { '(beforeinput)': 'onBeforeInput($event)' },
})
export class BbDigits {
  public readonly bbDigits = input<'' | 'decimal'>('');

  protected onBeforeInput(event: InputEvent): void {
    const refused = this.bbDigits() === 'decimal' ? /[^\d.,]/ : /\D/;
    if (event.data && refused.test(event.data)) event.preventDefault();
  }
}
