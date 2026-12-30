import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faChevronDown,
  faChevronRight,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { usageKey } from '../../../components/managers/usage';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { formatBytes, formatBytesPerSec } from '../../../pipes/format-bytes';
import { LabelColorsService } from '../../../services/label-colors.service';
import { PlatformService } from '../../../services/platform.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { splitTags } from '../../../utils/split-tags';
import type { TorrentGroup } from '../../../utils/torrent-groups';

/** The heading of a group in the torrent list; opens and closes it. */
@Component({
  selector: 'app-torrent-group-header',
  imports: [BbTooltip, FontAwesomeModule, TranslatePipe],
  template: `
    <button
      type="button"
      class="bb-group"
      data-testid="torrent-group"
      [attr.aria-expanded]="!group().closed"
      (click)="toggled.emit()"
    >
      <fa-icon
        class="bb-group__chevron"
        [icon]="group().closed ? icons.faChevronRight : icons.faChevronDown"
        [fixedWidth]="true"
      ></fa-icon>
      <span class="bb-group__name" [bbTooltip]="group().label" overflowOnly>
        @if (chips(); as chips) {
          @for (chip of chips; track chip.name) {
            <span class="bb-label-chip" [attr.data-label-color]="chip.color">{{ chip.name }}</span>
          }
        } @else {
          {{ group().label }}
        }
      </span>
      <span class="bb-group__meta"
        >{{ isPhone() ? count() : (usageKey(count()) | translate: { count: count() }) }} -
        {{ size() }}</span
      >
      <span class="bb-group__speeds">
        @if (group().dlspeed > 0) {
          <span
            ><fa-icon class="text-success" [icon]="icons.faArrowDown"></fa-icon>
            {{ speed(group().dlspeed) }}</span
          >
        }
        @if (group().upspeed > 0) {
          <span
            ><fa-icon class="text-info" [icon]="icons.faArrowUp"></fa-icon>
            {{ speed(group().upspeed) }}</span
          >
        }
      </span>
    </button>
  `,
  styleUrl: './torrent-group-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentGroupHeader {
  readonly group = input.required<TorrentGroup<unknown>>();
  readonly toggled = output<void>();

  private readonly labelColors = inject(LabelColorsService);
  private readonly by = inject(TorrentListStateService).group;

  /** The category or the tags, when one of them has a color. */
  protected readonly chips = computed(() => {
    const by = this.by();
    if (by !== 'category' && by !== 'tag') return null;
    const { key } = this.group();
    const chips = (by === 'tag' ? splitTags(key) : [key]).map((name) => ({
      name,
      color: this.labelColors.of(by, name),
    }));
    return chips.some(({ color }) => color) ? chips : null;
  });

  protected readonly isPhone = inject(PlatformService).isPhone;
  protected readonly icons = { faArrowDown, faArrowUp, faChevronDown, faChevronRight };
  protected readonly usageKey = usageKey;
  protected readonly speed = formatBytesPerSec;
  protected readonly count = computed(() => this.group().items.length);
  protected readonly size = computed(() => formatBytes(this.group().size));
}
