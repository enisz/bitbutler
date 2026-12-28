import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService } from '@ngx-translate/core';
import { ClosableModal } from '../models/guardable-modal.interface';
import { ConfirmService } from './confirm.service';
import { ToastService } from './toast.service';

/** Closes the open dialogs before the view changes under them. */
@Injectable({ providedIn: 'root' })
export class ModalLeaveService {
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private openModals: NgbModalRef[] = [];

  constructor() {
    inject(NgbModal)
      .activeInstances.pipe(takeUntilDestroyed(inject(DestroyRef)))
      // A copy: ng-bootstrap emits the same array each time and changes it in place.
      .subscribe((modals) => (this.openModals = [...modals]));
  }

  /**
   * Closes every dialog, the topmost first. False if one has to stay: an operation runs in it, or
   * the user chose to keep its unsaved changes.
   */
  async closeAll(): Promise<boolean> {
    const modals = [...this.openModals].reverse();

    // Checked for all of them first, so that nothing closes when the view cannot change anyway.
    if (modals.some((ref) => this.instanceOf(ref)?.isBusy?.())) {
      this.toastService.warning(
        this.translateService.instant('services.modal-leave.toast.busy'),
        this.translateService.instant('services.modal-leave.toast.busy-title'),
      );
      return false;
    }

    for (const ref of modals) {
      const instance = this.instanceOf(ref);
      if (!(await this.mayClose(instance))) return false;
      ref.dismiss();
      await ref.result.catch(() => undefined);
      instance?.onLeave?.();
    }
    return true;
  }

  private async mayClose(instance: ClosableModal | undefined): Promise<boolean> {
    if (instance?.canDeactivate) return instance.canDeactivate();
    if (!instance?.hasUnsavedChanges?.()) return true;

    return this.confirmService.confirm(
      'components.modals.guard.unsaved-title',
      'components.modals.guard.unsaved-message',
      'components.modals.guard.btn-leave',
      'components.modals.guard.btn-stay',
    );
  }

  private instanceOf(ref: NgbModalRef): ClosableModal | undefined {
    return ref.componentInstance as ClosableModal | undefined;
  }
}
