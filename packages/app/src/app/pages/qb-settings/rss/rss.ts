import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbOptionText } from '../../../directives/bb-option-text';
import { createPreferencesAutoSave } from '../preferences-auto-save';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbSettingsTabComponent } from '../qb-settings.interface';

const numberOptions = {
  nonNullable: true as const,
  updateOn: 'blur' as const,
  validators: [Validators.required, Validators.min(1)],
};

@Component({
  selector: 'app-qb-settings-rss',
  imports: [BbOptionText, BbSectionCard, BbSwitch, ReactiveFormsModule, TranslatePipe],
  templateUrl: './rss.html',
  styleUrl: '../queue-limits/queue-limits.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QbRss implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);

  public readonly form = new FormGroup({
    rss_processing_enabled: new FormControl(false, { nonNullable: true }),
    rss_refresh_interval: new FormControl(30, numberOptions),
    rss_max_articles_per_feed: new FormControl(50, numberOptions),
    rss_auto_downloading_enabled: new FormControl(false, { nonNullable: true }),
  });

  private readonly autoSave = createPreferencesAutoSave(this.form, (raw) => ({ ...raw }));

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) {
      this.form.setValue(
        {
          rss_processing_enabled: prefs.rss_processing_enabled,
          rss_refresh_interval: prefs.rss_refresh_interval,
          rss_max_articles_per_feed: prefs.rss_max_articles_per_feed,
          rss_auto_downloading_enabled: prefs.rss_auto_downloading_enabled,
        },
        { emitEvent: false },
      );
    }
    // What was just loaded is the saved state.
    this.autoSave.reset();
  }
}
