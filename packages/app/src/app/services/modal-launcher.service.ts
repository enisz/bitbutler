import { Injectable, Type, inject } from '@angular/core';
import { NgbModal, NgbModalOptions, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { PlatformService } from './platform.service';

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

  open<T>(component: Type<T>, options: ModalLaunchOptions): NgbModalRef {
    return this.modalService.open(component, this.optionsFor(options));
  }

  optionsFor({ kind, size, ...options }: ModalLaunchOptions): NgbModalOptions {
    const phone = this.platform.isPhone();
    return {
      ...options,
      ...(kind === 'confirm' || (kind === 'dialog' && phone) ? { centered: true } : {}),
      size: size ?? DEFAULT_SIZES[kind],
      fullscreen: (kind === 'form' || kind === 'page') && phone,
      ...(kind === 'dialog'
        ? { windowClass: [options.windowClass, 'bb-modal-dialog'].filter(Boolean).join(' ') }
        : {}),
    };
  }
}
