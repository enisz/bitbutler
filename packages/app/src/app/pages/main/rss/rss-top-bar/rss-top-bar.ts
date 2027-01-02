import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faBars, faCheckDouble, faGear, faRotate } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { CommandBusService } from '../../../../services/command-bus.service';
import { PlatformService } from '../../../../services/platform.service';
import { QbPollingService } from '../../../../services/qb-polling.service';
import { RssStoreService } from '../../../../services/rss-store.service';
import { HeaderButton } from '../../header-button/header-button';

@Component({
  selector: 'app-rss-top-bar',
  imports: [FontAwesomeModule, HeaderButton, TranslatePipe],
  templateUrl: './rss-top-bar.html',
  // The bar of the overview, with more buttons.
  styleUrls: ['../../overview/overview-top-bar/overview-top-bar.scss', './rss-top-bar.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RssTopBar {
  private readonly commandBus = inject(CommandBusService);
  protected readonly store = inject(RssStoreService);
  private readonly polling = inject(QbPollingService);
  protected readonly reconnecting = computed(() => this.polling.linkState() === 'reconnecting');
  protected readonly isPhone = inject(PlatformService).isPhone;

  /** Whether the sidebar is a drawer that needs a button here. */
  public readonly menuButton = input(false);
  public readonly menu = output<void>();

  protected readonly icons = { faBars, faCheckDouble, faGear, faRotate };

  protected openSettings(): void {
    this.commandBus.emit({ type: 'UI_OPEN_SETTINGS', pane: 'rss' });
  }
}
