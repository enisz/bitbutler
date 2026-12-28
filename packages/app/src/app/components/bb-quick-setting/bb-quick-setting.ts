import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, input, model } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../directives/bb-tooltip';
import { DropdownBack } from '../../directives/dropdown-back';
import { fitToViewport } from '../../utils/dropdown-popper';

export interface BbQuickSettingOption {
  value: string;
  label: string;
}

/** An icon button opening a short list of choices, e.g. language or theme on the login page. */
@Component({
  selector: 'app-bb-quick-setting',
  imports: [
    NgTemplateOutlet,
    FontAwesomeModule,
    NgbDropdownModule,
    DropdownBack,
    TranslatePipe,
    BbTooltip,
  ],
  templateUrl: './bb-quick-setting.html',
  styleUrl: './bb-quick-setting.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbQuickSetting {
  public readonly icon = input.required<IconDefinition>();
  public readonly tooltipKey = input.required<string>();
  public readonly options = input.required<readonly BbQuickSettingOption[]>();
  public readonly value = model<string>();
  /** Drawn before each option's label, with the option as the implicit context. */
  public readonly optionIcon = input<TemplateRef<{ $implicit: BbQuickSettingOption }>>();

  protected readonly fitToViewport = fitToViewport;
}
