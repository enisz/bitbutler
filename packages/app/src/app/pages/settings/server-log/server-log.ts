import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { ServerStoreService } from '../../../services/server-store.service';
import { SettingsTabComponent } from '../settings.interface';
import { GeneralLog } from './general-log/general-log';
import { PeerLog } from './peer-log/peer-log';

const PANE_URL = /\/settings\/server-log(?:[?#]|$)/;
const TABS = ['general', 'peers'] as const;
type LogTab = (typeof TABS)[number];

/** The logs of the current qBittorrent server. Only the one on screen is followed. */
@Component({
  selector: 'app-server-log',
  imports: [TranslatePipe, GeneralLog, PeerLog],
  templateUrl: './server-log.html',
  styleUrl: './server-log.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLog implements SettingsTabComponent {
  private readonly router = inject(Router);
  private readonly serverStore = inject(ServerStoreService);

  protected readonly tabs = TABS;
  protected readonly activeTab = signal<LogTab>('general');

  // Every settings pane stays mounted: the log is only followed while this one is on screen.
  private readonly onScreen = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => PANE_URL.test(this.router.url)),
    ),
    { initialValue: false },
  );
  private readonly followed = computed(() =>
    this.onScreen() && this.serverStore.signedIn() ? this.serverStore.currentServerId() : null,
  );
  protected readonly generalServerId = computed(() =>
    this.activeTab() === 'general' ? this.followed() : null,
  );
  protected readonly peersServerId = computed(() =>
    this.activeTab() === 'peers' ? this.followed() : null,
  );
}
