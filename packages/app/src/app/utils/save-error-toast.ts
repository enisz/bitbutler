import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ToastService } from '../services/toast.service';

/** The one toast for a setting that could not be saved. Call it in an injection context. */
export function injectSaveErrorToast(): (error: unknown) => void {
  const toastService = inject(ToastService);
  const translateService = inject(TranslateService);

  return (error) =>
    toastService.danger(
      error instanceof Error ? error.message : String(error),
      translateService.instant('general.toast.save-setting-failed-title'),
    );
}
