import { Injectable, signal } from '@angular/core';
import { QbAppPreferences } from '../../models/qbittorrent.model';

/** The current server's qBittorrent preferences, as the panes last saw them. */
@Injectable()
export class QbSettingsStateService {
  private readonly _preferences = signal<QbAppPreferences | null>(null);

  public readonly preferences = this._preferences.asReadonly();

  public setPreferences(prefs: QbAppPreferences): void {
    this._preferences.set(prefs);
  }
}
