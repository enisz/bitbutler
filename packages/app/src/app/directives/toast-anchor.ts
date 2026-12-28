import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { ToastService } from '../services/toast.service';

/**
 * Marks a bar at the bottom of the window (a status bar, a full screen dialog's footer): the
 * toasts sit just above it while it is shown and not covered. `false` turns it off, for a footer
 * that is at the bottom only on some screens.
 */
@Directive({
  selector: '[bbToastAnchor]',
  host: { '(window:resize)': 'refresh()' },
})
export class ToastAnchor {
  readonly bbToastAnchor = input<boolean | ''>(true);

  private readonly toastService = inject(ToastService);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect((onCleanup) => {
      if (this.bbToastAnchor() === false) return;
      const release = this.toastService.registerAnchor(this.el);
      const resize =
        typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.refresh());
      resize?.observe(this.el);
      onCleanup(() => {
        resize?.disconnect();
        release();
      });
    });
  }

  protected refresh(): void {
    if (this.bbToastAnchor() !== false) this.toastService.refreshPosition();
  }
}
