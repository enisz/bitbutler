import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faCircleCheck,
  faCircleInfo,
  faCircleXmark,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { Toast, ToastAction, ToastType } from '../../models/toast.model';
import { PlatformService } from '../../services/platform.service';
import { ToastService } from '../../services/toast.service';

/** A phone has room for this many open toasts; the rest wait their turn. */
export const PHONE_MAX_VISIBLE_TOASTS = 3;

@Component({
  selector: 'bb-toast-container',
  standalone: true,
  imports: [FontAwesomeModule],
  templateUrl: './toast-overlay.html',
  styleUrls: ['./toast-overlay.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastOverlay {
  private readonly toastService = inject(ToastService);
  private readonly platform = inject(PlatformService);

  readonly toasts = signal<Toast[]>([]);
  /** Every toast off a phone; on a phone the newest open ones, plus those still leaving. */
  readonly visibleToasts = computed(() => {
    const toasts = this.toasts();
    if (!this.platform.isPhone()) return toasts;
    const shown = new Set(
      toasts
        .filter((t) => !t.isClosing)
        .slice(-PHONE_MAX_VISIBLE_TOASTS)
        .map((t) => t.id),
    );
    return toasts.filter((t) => t.isClosing || shown.has(t.id));
  });
  readonly xmark = faXmark;
  readonly icons: Record<ToastType, IconDefinition> = {
    primary: faCircleInfo,
    secondary: faCircleInfo,
    success: faCircleCheck,
    danger: faCircleXmark,
    warning: faTriangleExclamation,
    info: faCircleInfo,
    light: faCircleInfo,
    dark: faCircleInfo,
  };

  add(toast: Toast) {
    this.toasts.update((t) => [...t, toast]);
  }

  /** The same toast was shown again: count it, so it pulses. */
  repeat(id: string) {
    this.toasts.update((t) =>
      t.map((toast) => (toast.id === id ? { ...toast, repeats: (toast.repeats ?? 0) + 1 } : toast)),
    );
  }

  beginDismiss(id: string) {
    this.toasts.update((t) =>
      t.map((toast) => (toast.id === id ? { ...toast, isClosing: true } : toast)),
    );
  }

  remove(id: string) {
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }

  dismiss(id: string) {
    this.toastService.dismiss(id);
  }

  runAction(toast: Toast, action: ToastAction) {
    this.toastService.dismiss(toast.id, { actionChosen: true });
    action.onClick();
  }

  iconFor(type: ToastType) {
    return this.icons[type];
  }

  onEnter(id: string) {
    this.toastService.pause(id);
  }

  onLeave(id: string) {
    this.toastService.resume(id);
  }
}
