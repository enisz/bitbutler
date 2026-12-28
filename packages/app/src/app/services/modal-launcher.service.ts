import { Injectable, Type, inject } from '@angular/core';
import { NgbModal, NgbModalOptions, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { ClosableModal } from '../models/guardable-modal.interface';
import { BackService } from './back.service';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';

/**
 * - `confirm`: small and centered everywhere
 * - `dialog`: one or two fields; a dialog everywhere, small and centered on a phone
 * - `form`: a dialog, full screen on a phone
 * - `page`: a large dialog, full screen on a phone
 */
export type ModalKind = 'confirm' | 'dialog' | 'form' | 'page';

export type ModalLaunchOptions = Omit<NgbModalOptions, 'size' | 'fullscreen'> & {
  kind: ModalKind;
  /** Overrides the kind's default desktop size. */
  size?: 'sm' | 'md' | 'lg' | 'xl';
};

const DEFAULT_SIZES: Record<ModalKind, 'md' | 'lg' | 'xl'> = {
  confirm: 'md',
  dialog: 'md',
  form: 'lg',
  page: 'xl',
};

/** The one way to open a modal: every size and full screen decision is made here. */
@Injectable({ providedIn: 'root' })
export class ModalLauncherService {
  private readonly modalService = inject(NgbModal);
  private readonly platform = inject(PlatformService);
  private readonly toastService = inject(ToastService);
  private readonly backService = inject(BackService);

  open<T>(component: Type<T>, options: ModalLaunchOptions): NgbModalRef {
    const modalOptions = this.optionsFor(options);
    // While an operation runs in it, a dialog stays open whatever tries to dismiss it.
    const ref: NgbModalRef = this.modalService.open(component, {
      ...modalOptions,
      beforeDismiss: () =>
        !(ref.componentInstance as ClosableModal | undefined)?.isBusy?.() &&
        (modalOptions.beforeDismiss?.() ?? true),
    });
    const removeFromBack = this.closeOnBack();
    ref.result.then(removeFromBack, removeFromBack);
    if (modalOptions.fullscreen) {
      // A full screen modal covers the page's bars: the toasts sit above its footer instead. The
      // window is in the DOM now, its footer only once the content has rendered.
      const windows = document.querySelectorAll('ngb-modal-window');
      const modalWindow = windows[windows.length - 1];
      if (modalWindow) {
        const release = this.toastService.registerAnchor(() =>
          modalWindow.querySelector('.modal-footer'),
        );
        ref.result.then(release, release);
      }
    }
    if (options.kind === 'dialog' || options.kind === 'confirm') {
      // Their header X is hidden, but Bootstrap's focus trap still counts it as the first stop, so
      // Tab from the last button would go nowhere. Its content has rendered once it is shown.
      const windows = document.querySelectorAll('ngb-modal-window');
      const modalWindow = windows[windows.length - 1];
      ref.shown?.subscribe(() =>
        modalWindow?.querySelector('.modal-header .btn-close')?.setAttribute('tabindex', '-1'),
      );
    }
    return ref;
  }

  /** Back presses Escape in the dialog that was just opened, so it follows the dialog's own rules. */
  private closeOnBack(): () => void {
    const modalWindow = [...document.querySelectorAll('ngb-modal-window')].at(-1);
    return this.backService.push(() => {
      const focused = document.activeElement;
      const target = modalWindow?.contains(focused) ? focused : modalWindow;
      target?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    });
  }

  optionsFor({ kind, size, ...options }: ModalLaunchOptions): NgbModalOptions {
    const phone = this.platform.isPhone();
    return {
      ...options,
      ...(kind === 'confirm' || (kind === 'dialog' && phone) ? { centered: true } : {}),
      size: size ?? DEFAULT_SIZES[kind],
      fullscreen: (kind === 'form' || kind === 'page') && phone,
      // Their footer has the cancel button: no header X.
      ...(kind === 'dialog' || kind === 'confirm'
        ? { windowClass: [options.windowClass, 'bb-modal-dialog'].filter(Boolean).join(' ') }
        : {}),
    };
  }
}
