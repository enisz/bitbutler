import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { PlatformService } from '../services/platform.service';

@Directive({
  selector: '[autofocus]',
  standalone: true,
})
export class AutofocusDirective {
  private readonly elementRef = inject(ElementRef);

  readonly autofocus = input<boolean | string>(true);

  // On touch a focused field opens the keyboard over half the screen.
  private readonly platform = inject(PlatformService);

  constructor() {
    afterNextRender(() => {
      if (this.platform.isTouch()) return;
      const val = this.autofocus();
      if (val === '' || val === true || val === 'true') {
        setTimeout(() => this.elementRef.nativeElement.focus());
      }
    });
  }
}
