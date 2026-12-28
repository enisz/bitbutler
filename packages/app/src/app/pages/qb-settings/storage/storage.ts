import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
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

@Component({
  selector: 'app-qb-settings-storage',
  imports: [
    BbRadio,
    BbRadioGroup,
    BbSwitch,
    BbOptionText,
    BbSectionCard,
    CommonModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './storage.html',
  styleUrl: './storage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Storage implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly hasTempPath = computed(
    () => 'temp_path_enabled' in (this.stateService.preferences() ?? {}),
  );

  public readonly hasContentLayout = computed(
    () => 'torrent_content_layout' in (this.stateService.preferences() ?? {}),
  );

  public form = new FormGroup({
    save_path: new FormControl<string>('', {
      nonNullable: true,
      updateOn: 'blur',
      validators: Validators.required,
    }),
    temp_path_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    temp_path: new FormControl<string>('', {
      nonNullable: true,
      updateOn: 'blur',
      validators: Validators.required,
    }),
    incomplete_files_ext: new FormControl<boolean>(false, { nonNullable: true }),
    torrent_content_layout: new FormControl<string>('Original', { nonNullable: true }),
    auto_tmm_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    torrent_changed_tmm_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    category_changed_tmm_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    save_path_changed_tmm_enabled: new FormControl<boolean>(false, { nonNullable: true }),
  });

  private readonly autoSave = createPreferencesAutoSave(
    this.form,
    (raw) => ({
      save_path: raw.save_path,
      temp_path_enabled: raw.temp_path_enabled,
      temp_path: raw.temp_path,
      incomplete_files_ext: raw.incomplete_files_ext,
      torrent_content_layout: raw.torrent_content_layout,
      auto_tmm_enabled: raw.auto_tmm_enabled,
      torrent_changed_tmm_enabled: raw.torrent_changed_tmm_enabled,
      category_changed_tmm_enabled: raw.category_changed_tmm_enabled,
      save_path_changed_tmm_enabled: raw.save_path_changed_tmm_enabled,
    }),
    // Turning the separate folder on without a usable path must not be sent.
    [['temp_path_enabled', 'temp_path']],
  );

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) {
      this.form.patchValue(
        {
          save_path: prefs.save_path,
          temp_path_enabled: prefs.temp_path_enabled,
          temp_path: prefs.temp_path,
          incomplete_files_ext: prefs.incomplete_files_ext,
          torrent_content_layout: prefs.torrent_content_layout,
          auto_tmm_enabled: prefs.auto_tmm_enabled,
          torrent_changed_tmm_enabled: prefs.torrent_changed_tmm_enabled,
          category_changed_tmm_enabled: prefs.category_changed_tmm_enabled,
          save_path_changed_tmm_enabled: prefs.save_path_changed_tmm_enabled,
        },
        { emitEvent: false },
      );
      this.updateTempPathState(prefs.temp_path_enabled);
    }
    // What was just loaded is the saved state.
    this.autoSave.reset();

    this.form.controls.temp_path_enabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => this.updateTempPathState(enabled));
  }

  private updateTempPathState(enabled: boolean): void {
    if (enabled) {
      this.form.controls.temp_path.enable({ emitEvent: false });
    } else {
      this.form.controls.temp_path.disable({ emitEvent: false });
    }
  }
}
