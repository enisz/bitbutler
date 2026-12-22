import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { from, switchMap } from 'rxjs';
import { DEFAULT_SERVER_SETTINGS, ServerSettings } from '../../models/server-settings.model';
import { QbService } from '../../services/qb.service';
import { ServerSettingsService } from '../../services/server-settings.service';
import { ServerStoreService } from '../../services/server-store.service';
import { AutoSave, createAutoSave } from '../../utils/auto-save';
import { injectSaveErrorToast } from '../../utils/save-error-toast';
import { SettingsStateService } from './settings-state.service';

/** Typed paths are committed on blur, so a half-typed one is never saved. */
export function createPathMapping(remote: string | null = null, local = '') {
  return new FormGroup({
    remote: new FormControl<string | null>(remote, { updateOn: 'blur' }),
    local: new FormControl(local, { nonNullable: true, updateOn: 'blur' }),
  });
}

/**
 * Owns the per-server form shared by the Polling and Path Mappings panes. Edits are saved as
 * they are made; it reloads whenever the current server changes.
 */
@Injectable()
export class ServerSettingsFormService {
  private readonly serverSettingsService = inject(ServerSettingsService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly stateService = inject(SettingsStateService);
  private readonly qbService = inject(QbService);
  private readonly destroyRef = inject(DestroyRef);

  private loadToken = 0;

  public readonly defaultRemotePath = signal('');
  public readonly loaded = signal(false);

  public readonly form = new FormGroup({
    polling: new FormGroup({
      foreground: new FormControl(2000, { nonNullable: true }),
      background: new FormControl(5000, { nonNullable: true }),
    }),
    pathMappings: new FormArray([createPathMapping()]),
  });

  private autoSave!: AutoSave;

  constructor() {
    this.stateService.registerPaneActions('polling', {
      restoreDefaults: () => this.form.controls.polling.patchValue(DEFAULT_SERVER_SETTINGS.polling),
    });
    this.stateService.registerPaneActions('path-mappings', {
      restoreDefaults: () => this.replacePathMappings(DEFAULT_SERVER_SETTINGS.pathMappings),
    });

    this.autoSave = createAutoSave({
      form: this.form,
      toPayload: (raw) => this.toSettings(raw as ServerSettings),
      save: () => this.save(),
      onError: injectSaveErrorToast(),
      rowFactories: { pathMappings: () => createPathMapping() },
    });

    toObservable(this.serverStoreService.currentServerId)
      .pipe(
        switchMap(() => from(this.load())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  public async load(): Promise<void> {
    const token = ++this.loadToken;
    const settings: ServerSettings = await this.serverSettingsService.reload();
    if (token !== this.loadToken) return;

    const { pathMappings, ...rest } = settings;
    this.form.patchValue(rest, { emitEvent: false });

    this.setPathMappings(pathMappings ?? []);

    this.autoSave.reset();
    this.loaded.set(true);
    this.loadDefaultRemotePath();
  }

  private async save(): Promise<void> {
    await this.serverSettingsService.save(
      this.toSettings(this.form.getRawValue() as ServerSettings),
    );
  }

  // A row without a local path maps nothing; an empty remote path means the server's default.
  private toSettings(raw: ServerSettings): ServerSettings {
    return {
      ...raw,
      pathMappings: raw.pathMappings
        .filter((m) => !!m.local)
        .map((m) => ({ remote: m.remote || this.defaultRemotePath(), local: m.local })),
    };
  }

  private setPathMappings(mappings: { remote?: string | null; local: string }[]): void {
    const mappingsArray = this.form.controls.pathMappings;
    mappingsArray.clear({ emitEvent: false });
    const rows = mappings.length ? mappings : [{ remote: '', local: '' }];
    rows.forEach((mapping) => {
      mappingsArray.push(createPathMapping(mapping.remote || null, mapping.local), {
        emitEvent: false,
      });
    });
  }

  // The rows are replaced silently, so announce the change once for it to be saved.
  private replacePathMappings(mappings: { remote?: string | null; local: string }[]): void {
    this.setPathMappings(mappings);
    this.form.updateValueAndValidity();
  }

  private loadDefaultRemotePath(): void {
    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;

    this.qbService.app
      .preferences(serverId)
      .then((prefs) => {
        if (prefs.save_path) this.defaultRemotePath.set(prefs.save_path);
      })
      .catch(() => {});
  }
}
