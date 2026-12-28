import { Injectable } from '@angular/core';
import {
  DEFAULT_SERVER_LOG_GRID_SETTINGS,
  ServerLogGridSettings,
} from '../models/server-log-grid.model';
import { BaseSettingsService } from './base-settings.service';

@Injectable({ providedIn: 'root' })
export class ServerLogGridSettingsService extends BaseSettingsService<ServerLogGridSettings> {
  protected readonly SETTINGS_ID = 'ServerLogGridSettingsService';
  protected readonly DEFAULT_SETTINGS = DEFAULT_SERVER_LOG_GRID_SETTINGS;
}
