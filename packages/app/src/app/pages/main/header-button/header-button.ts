import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { PlatformService } from '../../../services/platform.service';

/**
 * A button on the right side of a header: the one of the toolbar (`styles/_toolbar-button.scss`)
 * with the icon after the label. Without room for the label a tooltip shows it.
 */
@Component({
  // On the button itself, so `disabled`, `click` and the test ids work as on any button.
  selector: 'button[app-header-button]',
  imports: [FontAwesomeModule],
  hostDirectives: [BbTooltip],
  host: {
    class: 'bb-tool',
    '[class.bb-tool--phone]': 'platform.isPhone()',
    '[attr.aria-label]': 'label()',
    '(click)': 'tooltip.close()',
  },
  template: `
    <span class="bb-tool__label">{{ label() }}</span>
    <span class="bb-tool__icon" aria-hidden="true">
      <fa-icon [icon]="icon()" [animation]="spin() ? 'spin' : undefined"></fa-icon>
    </span>
  `,
  styleUrl: './header-button.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderButton {
  protected readonly platform = inject(PlatformService);
  protected readonly tooltip = inject(NgbTooltip, { self: true });

  public readonly label = input.required<string>();
  public readonly icon = input.required<IconDefinition>();
  public readonly spin = input(false);

  constructor() {
    this.tooltip.placement = ['bottom', 'bottom-end'];
    this.tooltip.container = 'body';
    effect(() => {
      this.tooltip.ngbTooltip = this.label();
      this.tooltip.disableTooltip = !this.platform.compactToolbar();
    });
  }
}
