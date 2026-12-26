import { Injectable } from '@angular/core';
import { DEFAULT_GENERAL_SETTINGS, GeneralSettings } from '../models/general-settings.model';
import { BaseSettingsService } from './base-settings.service';

@Injectable({ providedIn: 'root' })
export class GeneralSettingsService extends BaseSettingsService<GeneralSettings> {
  protected readonly SETTINGS_ID = 'GeneralSettingsService';
  protected readonly DEFAULT_SETTINGS = DEFAULT_GENERAL_SETTINGS;

  // The toast position setting is gone: drop it, from its old and its new place, so it is not
  // saved back.
  protected override migrate(stored: Partial<GeneralSettings>): Partial<GeneralSettings> {
    const { toastPosition: _legacy, ...behavior } = (stored.behavior ?? {}) as Partial<
      GeneralSettings['behavior']
    > & { toastPosition?: unknown };
    const { position: _position, ...app } = (stored.notifications?.app ?? {}) as Partial<
      GeneralSettings['notifications']['app']
    > & { position?: unknown };

    return {
      ...stored,
      ...(stored.behavior ? { behavior } : {}),
      ...(stored.notifications?.app ? { notifications: { ...stored.notifications, app } } : {}),
    } as Partial<GeneralSettings>;
  }
}
