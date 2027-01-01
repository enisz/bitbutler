import { inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { QbAppPreferences } from '../../models/qbittorrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { AutoSave, createAutoSave } from '../../utils/auto-save';
import { injectSaveErrorToast } from '../../utils/save-error-toast';
import { QbSettingsStateService } from './qb-settings-state.service';

/** qBittorrent ignores one of these without the other, or takes the missing one for 0. */
const SENT_TOGETHER: (keyof QbAppPreferences)[][] = [
  ['max_ratio_enabled', 'max_ratio'],
  ['max_seeding_time_enabled', 'max_seeding_time'],
  ['schedule_from_hour', 'schedule_from_min'],
  ['schedule_to_hour', 'schedule_to_min'],
];

/** The changed preferences, with what has to go with them. */
function withCompanions(
  changed: Partial<QbAppPreferences>,
  stored: QbAppPreferences | null,
): Partial<QbAppPreferences> {
  if (!stored) return changed;
  const keys = SENT_TOGETHER.filter((group) => group.some((key) => key in changed)).flat();
  return { ...Object.fromEntries(keys.map((key) => [key, stored[key]])), ...changed };
}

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
      await qbService.app.setPreferences(
        serverStoreService.currentServerId()!,
        withCompanions(changed, stateService.preferences()),
      );
      // Read again: another pane may have saved meanwhile.
      const preferences = stateService.preferences();
      if (preferences) stateService.setPreferences({ ...preferences, ...changed });
    },
    onError: injectSaveErrorToast(),
    linked,
  });
}
