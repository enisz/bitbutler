import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faChartSimple, faRss, faTableList } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { MainView } from '../../../models/main-view.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { RssStoreService } from '../../../services/rss-store.service';
import { TorrentStatsService } from '../../../services/torrent-stats.service';

/** The switch between the views of the main page, on top of the sidebar. */
@Component({
  selector: 'app-view-nav',
  imports: [BbTooltip, FontAwesomeModule, TranslatePipe],
  templateUrl: './view-nav.html',
  styleUrl: './view-nav.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ViewNav {
  private readonly commandBus = inject(CommandBusService);

  public readonly active = input.required<MainView>();
  public readonly collapsed = input(false);

  /** A view was picked, even if it is the current one. */
  public readonly picked = output<void>();

  protected readonly problemCount = inject(TorrentStatsService).problemCount;

  protected readonly unreadCount = inject(RssStoreService).unreadCount;

  protected readonly items: { view: MainView; label: string; icon: typeof faTableList }[] = [
    { view: 'torrent-list', label: 'pages.main.view-nav.torrents', icon: faTableList },
    { view: 'overview', label: 'pages.main.view-nav.overview', icon: faChartSimple },
    { view: 'rss', label: 'pages.main.view-nav.rss', icon: faRss },
  ];

  protected select(view: MainView): void {
    this.commandBus.emit({ type: 'UI_VIEW_SELECT', viewId: view });
    this.picked.emit();
  }
}
