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
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbOptionText } from '../../../directives/bb-option-text';
import { createPreferencesAutoSave } from '../preferences-auto-save';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbSettingsTabComponent } from '../qb-settings.interface';

// qBittorrent uses -1 for "unlimited"; anything lower, or an empty field, is not sent.
const numberOptions = {
  nonNullable: true as const,
  updateOn: 'blur' as const,
  validators: [Validators.required, Validators.min(-1)],
};

@Component({
  selector: 'app-qb-settings-queue-limits',
  imports: [
    BbSwitch,
    BbOptionText,
    BbSectionCard,
    CommonModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './queue-limits.html',
  styleUrl: './queue-limits.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QueueLimits implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly hasAddToTop = computed(
    () => 'add_to_top_of_queue' in (this.stateService.preferences() ?? {}),
  );

  public form = new FormGroup({
    queueing_enabled: new FormControl<boolean>(false, { nonNullable: true }),
    max_active_downloads: new FormControl<number>(5, numberOptions),
    max_active_uploads: new FormControl<number>(5, numberOptions),
    max_active_torrents: new FormControl<number>(10, numberOptions),
    add_to_top_of_queue: new FormControl<boolean>(false, { nonNullable: true }),
  });

  private readonly autoSave = createPreferencesAutoSave(this.form, (raw) => ({
    queueing_enabled: raw.queueing_enabled,
    max_active_downloads: raw.max_active_downloads,
    max_active_uploads: raw.max_active_uploads,
    max_active_torrents: raw.max_active_torrents,
    add_to_top_of_queue: raw.add_to_top_of_queue,
  }));

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) {
      this.form.patchValue(
        {
          queueing_enabled: prefs.queueing_enabled,
          max_active_downloads: prefs.max_active_downloads,
          max_active_uploads: prefs.max_active_uploads,
          max_active_torrents: prefs.max_active_torrents,
          add_to_top_of_queue: prefs.add_to_top_of_queue,
        },
        { emitEvent: false },
      );
      this.updateQueueingState(prefs.queueing_enabled);
    }
    // What was just loaded is the saved state.
    this.autoSave.reset();

    this.form.controls.queueing_enabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => this.updateQueueingState(enabled));
  }

  private updateQueueingState(enabled: boolean): void {
    const subControls = [
      this.form.controls.max_active_downloads,
      this.form.controls.max_active_uploads,
      this.form.controls.max_active_torrents,
    ];
    subControls.forEach((c) =>
      enabled ? c.enable({ emitEvent: false }) : c.disable({ emitEvent: false }),
    );
  }
}
