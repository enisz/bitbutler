import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { PlatformService } from '../../../services/platform.service';
import { GeneralSettingsFormService } from '../general-settings-form.service';
import { SettingsTabComponent } from '../settings.interface';

@Component({
  selector: 'app-notifications',
  imports: [BbSwitch, BbSectionCard, CommonModule, ReactiveFormsModule, BbSpinner, TranslatePipe],
  templateUrl: './notifications.html',
  styleUrl: './notifications.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Notifications implements SettingsTabComponent {
  private readonly formService = inject(GeneralSettingsFormService);

  public readonly generalSettingsForm = this.formService.form;
  public readonly settingsLoaded = this.formService.loaded;
  protected readonly osNotifications = inject(PlatformService).can('osNotifications');
}
