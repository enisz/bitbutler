import { Injectable, computed, inject, signal } from '@angular/core';
import type { UpdateCheckResponse } from '@bitbutler/shared';
import { normalizeVersionTag } from '../models/update-settings.model';
import { ElectronService } from './electron.service';
import { UpdateSettingsService } from './update-settings.service';
import { UpdaterService } from './updater.service';

/** The last look for a new release, kept for the session so the Updates pane can show it. */
/**
 * In localStorage, not in the settings table: the time belongs to this device and must not travel
 * with an exported configuration.
 */
const LAST_CHECKED_AT_KEY = 'bb.updates.lastCheckedAt';

/** Unix seconds, `null` when never stored or unreadable. */
function readLastCheckedAt(): number | null {
  const seconds = Number(localStorage.getItem(LAST_CHECKED_AT_KEY));
  return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
}

@Injectable({ providedIn: 'root' })
export class UpdateCheckService {
  private readonly electronService = inject(ElectronService);
  private readonly updateSettingsService = inject(UpdateSettingsService);
  private readonly updaterService = inject(UpdaterService);

  private readonly _checking = signal(false);
  private readonly _result = signal<UpdateCheckResponse | null>(null);
  private readonly _error = signal<string | null>(null);
  private readonly _lastCheckedAt = signal<number | null>(readLastCheckedAt());
  private readonly _skippedVersion = signal<string | null>(null);

  readonly checking = this._checking.asReadonly();
  /** The last successful answer, its releases newest first. */
  readonly result = this._result.asReadonly();
  readonly error = this._error.asReadonly();
  /** Unix seconds. */
  readonly lastCheckedAt = this._lastCheckedAt.asReadonly();
  readonly skippedVersion = this._skippedVersion.asReadonly();

  readonly latestSkipped = computed(() => {
    const latest = this.result()?.releases?.[0];
    return !!latest && normalizeVersionTag(latest.tag_name) === this.skippedVersion();
  });

  /** `null` when a check is already running. */
  async check(): Promise<UpdateCheckResponse | null> {
    if (this.checking()) return null;
    this._checking.set(true);
    this._error.set(null);
    // A failed download would otherwise stay on screen over the new answer.
    if (this.updaterService.status() === 'error') this.updaterService.reset();

    try {
      await this.loadSkippedVersion();
      const response = await this.electronService.checkForUpdate();
      if (response.error) {
        this._error.set(String(response.error));
      } else {
        this._result.set(response);
        this.rememberLastCheckedAt();
      }
      return response;
    } catch (error) {
      const message = (error as Error).message;
      this._error.set(message);
      return { updateAvailable: false, error: message };
    } finally {
      this._checking.set(false);
    }
  }

  async skipLatest(): Promise<void> {
    const latest = this.result()?.releases?.[0];
    if (!latest) return;

    const skippedVersion = normalizeVersionTag(latest.tag_name);
    await this.updateSettingsService.save({ skippedVersion });
    this._skippedVersion.set(skippedVersion);
  }

  /** Only a successful check counts: a failed one says nothing about whether the app is current. */
  private rememberLastCheckedAt(): void {
    const seconds = Math.floor(Date.now() / 1000);
    this._lastCheckedAt.set(seconds);
    localStorage.setItem(LAST_CHECKED_AT_KEY, String(seconds));
  }

  private async loadSkippedVersion(): Promise<void> {
    try {
      const { skippedVersion } = await this.updateSettingsService.load();
      this._skippedVersion.set(skippedVersion);
    } catch (error) {
      console.error(UpdateCheckService.name, 'loadSkippedVersion', error);
    }
  }
}
