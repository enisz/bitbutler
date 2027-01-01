import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbRadio } from '../../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../../components/form-controls/bb-radio-group/bb-radio-group';
import { BbDigits } from '../../../directives/bb-digits';
import { BbOptionText } from '../../../directives/bb-option-text';
import { RatioLimitPipe } from '../../../pipes/ratio-limit-pipe';
import { TimeLimitPipe } from '../../../pipes/time-limit-pipe';
import { createPreferencesAutoSave } from '../preferences-auto-save';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbSettingsTabComponent } from '../qb-settings.interface';

// A field that is empty or below 0 is not sent.
const numberOptions = {
  nonNullable: true as const,
  updateOn: 'blur' as const,
  validators: [Validators.required, Validators.min(0)],
};

// qBittorrent gives -1 for a limit that is off; these are what one starts from, as on its own page.
const DEFAULT_RATIO = 1;
const DEFAULT_MINUTES = 1440;

@Component({
  selector: 'app-qb-settings-seeding-ratios',
  imports: [
    BbDigits,
    BbRadio,
    BbRadioGroup,
    BbOptionText,
    BbSectionCard,
    CommonModule,
    ReactiveFormsModule,
    TranslatePipe,
    RatioLimitPipe,
    TimeLimitPipe,
  ],
  templateUrl: './seeding-ratios.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeedingRatios implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly destroyRef = inject(DestroyRef);

  public form = new FormGroup({
    max_ratio_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    max_ratio: new FormControl<number>(0, numberOptions),
    max_ratio_act: new FormControl<number>(0, { nonNullable: true }),
    max_seeding_time_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    max_seeding_time: new FormControl<number>(0, numberOptions),
  });

  private readonly autoSave = createPreferencesAutoSave(
    this.form,
    (raw) => ({
      max_ratio_enabled: raw.max_ratio_enabled,
      max_ratio: raw.max_ratio,
      max_ratio_act: raw.max_ratio_act,
      max_seeding_time_enabled: raw.max_seeding_time_enabled,
      max_seeding_time: raw.max_seeding_time,
    }),
    // A limit must not be switched on without a usable value.
    [
      ['max_ratio_enabled', 'max_ratio'],
      ['max_seeding_time_enabled', 'max_seeding_time'],
    ],
  );

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) {
      this.form.patchValue(
        {
          max_ratio_enabled: prefs.max_ratio_enabled,
          max_ratio: prefs.max_ratio,
          max_ratio_act: prefs.max_ratio_act,
          max_seeding_time_enabled: prefs.max_seeding_time_enabled,
          max_seeding_time: prefs.max_seeding_time,
        },
        { emitEvent: false },
      );
      this.updateRatioState(prefs.max_ratio_enabled);
      this.updateSeedingTimeState(prefs.max_seeding_time_enabled);
    }
    // What was just loaded is the saved state.
    this.autoSave.reset();

    this.form.controls.max_ratio_enabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => this.updateRatioState(enabled));

    this.form.controls.max_seeding_time_enabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => this.updateSeedingTimeState(enabled));
  }

  private updateRatioState(enabled: boolean): void {
    this.setLimit(this.form.controls.max_ratio, enabled, DEFAULT_RATIO);
    this.updateActionState();
  }

  private updateSeedingTimeState(enabled: boolean): void {
    this.setLimit(this.form.controls.max_seeding_time, enabled, DEFAULT_MINUTES);
    this.updateActionState();
  }

  // As in qBittorrent, one action applies to whichever limit is reached first, so it is
  // available while either limit is on.
  private updateActionState(): void {
    const { max_ratio_enabled, max_seeding_time_enabled } = this.form.getRawValue();
    this.setEnabled(
      this.form.controls.max_ratio_act,
      max_ratio_enabled || max_seeding_time_enabled,
    );
  }

  private setLimit(control: FormControl<number>, enabled: boolean, initial: number): void {
    if (enabled && control.value < 0) control.setValue(initial, { emitEvent: false });
    this.setEnabled(control, enabled);
  }

  private setEnabled(control: FormControl, enabled: boolean): void {
    if (enabled) {
      control.enable({ emitEvent: false });
    } else {
      control.disable({ emitEvent: false });
    }
  }
}
