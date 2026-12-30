import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { TranslatePipe } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { LocalTimestampPipe } from '../../../../pipes/local-timestamp-pipe';
import { isSelectingText } from '../../../../utils/selection';
import { LogItem } from '../log-data.service';

/** The cards differ in height, which rules out a virtual list: they are added in steps instead. */
export const CARD_STEP = 100;
const LOAD_AHEAD_PX = 1000;

export interface LogCard {
  /** What the card shows in the first place, and what a click copies. */
  text: string;
  /** A short text, such as an address, stands out. */
  strong?: boolean;
  /** Gives the card its color. */
  level: 'normal' | 'info' | 'warning' | 'critical';
  icon: IconDefinition;
  labelKey: string;
  detail?: string;
}

@Component({
  selector: 'app-log-cards',
  imports: [FaIconComponent, TranslatePipe, TimeagoPipe, LocalTimestampPipe],
  host: { '(scroll)': 'onScroll($event)' },
  templateUrl: './log-cards.html',
  styleUrl: './log-cards.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogCards<E extends LogItem> {
  public readonly entries = input.required<E[]>();
  /** Turns an entry into what its card shows. */
  public readonly describe = input.required<(entry: E) => LogCard>();
  public readonly copyText = output<string>();

  private readonly limit = signal(CARD_STEP);
  protected readonly shown = computed(() => this.entries().slice(0, this.limit()));

  protected onScroll(event: Event): void {
    const { scrollTop, clientHeight, scrollHeight } = event.target as HTMLElement;
    if (scrollTop + clientHeight < scrollHeight - LOAD_AHEAD_PX) return;
    if (this.limit() < this.entries().length) this.limit.update((limit) => limit + CARD_STEP);
  }

  protected onClick(text: string): void {
    if (!isSelectingText()) this.copyText.emit(text);
  }
}
