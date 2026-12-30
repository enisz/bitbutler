import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { faArrowsRotate } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../../../components/bb-btn-content/bb-btn-content';
import { BbSpinner } from '../../../../components/bb-spinner/bb-spinner';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { PlatformService } from '../../../../services/platform.service';
import { ToastService } from '../../../../services/toast.service';
import { LogCard, LogCards } from '../log-cards/log-cards';
import { ServerLogDataService } from '../server-log-data.service';
import { ServerLogGrid } from '../server-log-grid/server-log-grid';
import { LOG_LEVELS, filterLog, logLevel, mayHoldSecret } from '../server-log.model';

/** The general log of a qBittorrent server: a grid, or cards on a phone. */
@Component({
  selector: 'app-general-log',
  imports: [TranslatePipe, BbBtnContent, BbSpinner, ServerLogGrid, LogCards],
  providers: [ServerLogDataService],
  templateUrl: './general-log.html',
  styleUrl: '../log-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneralLog {
  /** The server to follow, null while the log is not on screen. */
  public readonly serverId = input.required<string | null>();

  private readonly data = inject(ServerLogDataService);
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

  protected readonly describe = (entry: QbLogEntry): LogCard => {
    const { id, icon, labelKey } = logLevel(entry.type);
    return { text: entry.message, level: id, icon, labelKey };
  };

  constructor() {
    effect(() => {
      const serverId = this.serverId();
      untracked(() => (serverId ? this.data.start(serverId) : this.data.stop()));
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
