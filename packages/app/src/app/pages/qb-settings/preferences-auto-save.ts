import { inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { QbAppPreferences } from '../../models/qbittorrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { AutoSave, createAutoSave } from '../../utils/auto-save';
import { injectSaveErrorToast } from '../../utils/save-error-toast';
import { QbSettingsStateService } from './qb-settings-state.service';

/** Instant save for a qBittorrent pane: only the changed preferences are sent. */
export function createPreferencesAutoSave<TForm extends AbstractControl>(
  form: TForm,
  toPayload: (raw: ReturnType<TForm['getRawValue']>) => Partial<QbAppPreferences>,
  linked?: string[][],
): AutoSave {
  const qbService = inject(QbService);
  const serverStoreService = inject(ServerStoreService);
  const stateService = inject(QbSettingsStateService);

  return createAutoSave<TForm, Partial<QbAppPreferences>>({
    form,
    toPayload,
    save: async (changed) => {
      await qbService.app.setPreferences(serverStoreService.currentServerId()!, changed);
      const preferences = stateService.preferences();
      if (preferences) stateService.setPreferences({ ...preferences, ...changed });
    },
    onError: injectSaveErrorToast(),
    linked,
  });
}
