import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { TranslatePipe } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { QbLogEntry } from '../../../../models/qbittorrent.model';
import { LocalTimestampPipe } from '../../../../pipes/local-timestamp-pipe';
import { isSelectingText } from '../../../../utils/selection';
import { logLevel } from '../server-log.model';

/** The cards differ in height, which rules out a virtual list: they are added in steps instead. */
export const CARD_STEP = 100;
const LOAD_AHEAD_PX = 1000;

@Component({
  selector: 'app-server-log-cards',
  imports: [FaIconComponent, TranslatePipe, TimeagoPipe, LocalTimestampPipe],
  host: { '(scroll)': 'onScroll($event)' },
  templateUrl: './server-log-cards.html',
  styleUrl: './server-log-cards.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerLogCards {
  public readonly entries = input.required<QbLogEntry[]>();
  public readonly copyMessage = output<string>();

  protected readonly level = logLevel;
  private readonly limit = signal(CARD_STEP);
  protected readonly shown = computed(() => this.entries().slice(0, this.limit()));

  protected onScroll(event: Event): void {
    const { scrollTop, clientHeight, scrollHeight } = event.target as HTMLElement;
    if (scrollTop + clientHeight < scrollHeight - LOAD_AHEAD_PX) return;
    if (this.limit() < this.entries().length) this.limit.update((limit) => limit + CARD_STEP);
  }

  protected onClick(entry: QbLogEntry): void {
    if (!isSelectingText()) this.copyMessage.emit(entry.message);
  }
}
