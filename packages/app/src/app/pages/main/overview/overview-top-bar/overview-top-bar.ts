import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faBars, faGear } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { CommandBusService } from '../../../../services/command-bus.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';

@Component({
  selector: 'app-overview-top-bar',
  imports: [FontAwesomeModule, TranslatePipe],
  templateUrl: './overview-top-bar.html',
  styleUrl: './overview-top-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewTopBar {
  private readonly commandBus = inject(CommandBusService);

  /** Whether the sidebar is a drawer that needs a button here. */
  public readonly menuButton = input(false);
  public readonly menu = output<void>();

  protected readonly server = inject(ServerStoreService).currentServer;
  protected readonly torrentCount = inject(TorrentStoreService).totalCount;
  protected readonly icons = { faBars, faGear };

  protected openSettings(): void {
    this.commandBus.emit({ type: 'UI_OPEN_SETTINGS' });
  }
}
