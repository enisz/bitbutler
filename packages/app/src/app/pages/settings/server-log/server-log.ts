import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { faArrowsRotate } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { QbLogMessageType } from '../../../models/qbittorrent.model';
import { PlatformService } from '../../../services/platform.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { SettingsTabComponent } from '../settings.interface';
import { ServerLogCards } from './server-log-cards/server-log-cards';
import { ServerLogDataService } from './server-log-data.service';
import { ServerLogGrid } from './server-log-grid/server-log-grid';
import { LOG_LEVELS, filterLog, mayHoldSecret } from './server-log.model';

const PANE_URL = /\/settings\/server-log(?:[?#]|$)/;

/** The log of the current qBittorrent server: a grid, or cards on a phone. */
@Component({
  selector: 'app-server-log',
  imports: [TranslatePipe, BbBtnContent, BbSpinner, ServerLogGrid, ServerLogCards],
  providers: [ServerLogDataService],
  templateUrl: './server-log.html',
  styleUrl: './server-log.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLog implements SettingsTabComponent {
  private readonly data = inject(ServerLogDataService);
  private readonly router = inject(Router);
  private readonly serverStore = inject(ServerStoreService);
  private readonly clipboard = inject(Clipboard);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public readonly isPhone = inject(PlatformService).isPhone;
  public readonly levels = LOG_LEVELS;
  public readonly status = this.data.status;
  public readonly refreshing = this.data.refreshing;
  public readonly icons = { faArrowsRotate };
  public readonly total = computed(() => this.data.entries().length);

  public readonly searchText = signal('');
  public readonly activeLevels = signal<ReadonlySet<QbLogMessageType>>(
    new Set(LOG_LEVELS.map((level) => level.type)),
  );
  public readonly visible = computed(() =>
    filterLog(this.data.entries(), this.activeLevels(), this.searchText()),
  );

  // Every settings pane stays mounted: the log is only followed while this one is on screen.
  private readonly onScreen = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => PANE_URL.test(this.router.url)),
    ),
    { initialValue: false },
  );

  constructor() {
    effect(() => {
      const serverId = this.serverStore.signedIn() ? this.serverStore.currentServerId() : null;
      const onScreen = this.onScreen();
      untracked(() => {
        if (onScreen && serverId) this.data.start(serverId);
        else this.data.stop();
      });
    });
  }

  public toggleLevel(type: QbLogMessageType): void {
    this.activeLevels.update((active) => {
      const next = new Set(active);
      if (!next.delete(type)) next.add(type);
      return next;
    });
  }

  public refresh(): void {
    void this.data.refresh();
  }

  public retry(): void {
    this.data.retry();
  }

  public copy(message: string): void {
    this.clipboard.copy(message);
    if (!mayHoldSecret(message)) {
      this.toastService.copied(
        message,
        this.translateService.instant('pages.settings.tab.server-log.col.message'),
      );
      return;
    }
    this.toastService.showText(
      this.translateService.instant('pages.settings.tab.server-log.secret-warning'),
      {
        title: this.translateService.instant('general.toast.copied-to-clipboard'),
        type: 'warning',
        notifyOs: false,
      },
    );
  }
}
