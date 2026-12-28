import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map, startWith } from 'rxjs';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { DEFAULT_LOCALE, LANGUAGE_LOCALE_MAP } from '../../../models/general-settings.model';
import { PlatformService } from '../../../services/platform.service';
import { ServerSettingsFormService } from '../server-settings-form.service';
import { SettingsTabComponent } from '../settings.interface';

/** Below this interval the pane warns that polling this often can cause problems. */
const LOW_INTERVAL_MS = 2000;

@Component({
  selector: 'app-polling',
  imports: [BbSectionCard, ReactiveFormsModule, FontAwesomeModule, BbSpinner, TranslatePipe],
  templateUrl: './polling.html',
  styleUrl: './polling.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Polling implements SettingsTabComponent {
  private readonly formService = inject(ServerSettingsFormService);
  private readonly translateService = inject(TranslateService);

  public readonly icons = { faTriangleExclamation };
  public readonly min = 1000;
  public readonly max = 10000;
  public readonly step = 500;

  public readonly serverSettingsForm = this.formService.form;
  public readonly settingsLoaded = this.formService.loaded;
  /** A phone has no room for the long labels: the card's title already says what they time. */
  public readonly isPhone = inject(PlatformService).isPhone;
  public readonly lang = toSignal(
    this.translateService.onLangChange.pipe(
      map((event) => event.lang),
      startWith(this.translateService.getCurrentLang()),
    ),
    { initialValue: this.translateService.getCurrentLang() },
  );

  private readonly intervals = toSignal(
    this.serverSettingsForm.controls.polling.valueChanges.pipe(
      map(() => this.serverSettingsForm.controls.polling.getRawValue()),
      startWith(this.serverSettingsForm.controls.polling.getRawValue()),
    ),
    { initialValue: this.serverSettingsForm.controls.polling.getRawValue() },
  );

  public value(id: 'foreground' | 'background'): number {
    return this.intervals()[id];
  }

  public low(id: 'foreground' | 'background'): boolean {
    return this.value(id) < LOW_INTERVAL_MS;
  }

  /** Milliseconds as seconds in the language's number format: 2,5 in Hungarian, 2.5 in English. */
  public seconds(ms: number, lang: string | undefined): string {
    const locale = (lang && LANGUAGE_LOCALE_MAP[lang]) || DEFAULT_LOCALE;
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms / 1000);
  }
}
