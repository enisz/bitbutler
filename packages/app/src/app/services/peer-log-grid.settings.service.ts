import { Injectable } from '@angular/core';
import { DEFAULT_PEER_LOG_GRID_SETTINGS, PeerLogGridSettings } from '../models/peer-log-grid.model';
import { BaseSettingsService } from './base-settings.service';

@Injectable({ providedIn: 'root' })
export class PeerLogGridSettingsService extends BaseSettingsService<PeerLogGridSettings> {
  protected readonly SETTINGS_ID = 'PeerLogGridSettingsService';
  protected readonly DEFAULT_SETTINGS = DEFAULT_PEER_LOG_GRID_SETTINGS;
}
