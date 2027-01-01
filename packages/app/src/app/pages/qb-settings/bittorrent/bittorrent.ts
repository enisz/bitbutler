import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbRadio } from '../../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../../components/form-controls/bb-radio-group/bb-radio-group';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbOptionText } from '../../../directives/bb-option-text';
import { createPreferencesAutoSave } from '../preferences-auto-save';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbSettingsTabComponent } from '../qb-settings.interface';
import { BannedIps } from './banned-ips';

const flag = () => new FormControl<boolean>(false, { nonNullable: true });

/** How the server finds peers, and which ones it talks to. */
@Component({
  selector: 'app-qb-settings-bittorrent',
  imports: [
    BannedIps,
    BbOptionText,
    BbRadio,
    BbRadioGroup,
    BbSectionCard,
    BbSwitch,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './bittorrent.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Bittorrent implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly destroyRef = inject(DestroyRef);

  // qBittorrent's numbers: preferred, required, disabled.
  protected readonly encryptionModes = [0, 1, 2];

  public readonly form = new FormGroup({
    dht: flag(),
    pex: flag(),
    lsd: flag(),
    encryption: new FormControl<number>(0, { nonNullable: true }),
    anonymous_mode: flag(),
    ip_filter_enabled: flag(),
    ip_filter_path: new FormControl<string>('', {
      nonNullable: true,
      updateOn: 'blur',
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    ip_filter_trackers: flag(),
  });
  protected readonly value = signal(this.form.getRawValue());

  // The filter is only switched on once it has a file to read.
  private readonly autoSave = createPreferencesAutoSave(this.form, (raw) => ({ ...raw }), [
    ['ip_filter_enabled', 'ip_filter_path'],
  ]);

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) this.form.patchValue(prefs, { emitEvent: false });
    this.follow();
    // What was just loaded is the saved state.
    this.autoSave.reset();

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.value.set(this.form.getRawValue()));
    this.form.controls.ip_filter_enabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.follow());
  }

  private follow(): void {
    const { ip_filter_enabled, ip_filter_path } = this.form.controls;
    if (ip_filter_enabled.value) ip_filter_path.enable({ emitEvent: false });
    else ip_filter_path.disable({ emitEvent: false });
    this.value.set(this.form.getRawValue());
  }
}
