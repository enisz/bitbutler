import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { formatBytesPerSec } from '../../../../pipes/format-bytes';
import { ago } from '../../../../utils/ago';
import {
  HISTORY_MS,
  SpeedSample,
  sampleAt,
  segments,
  speedScale,
} from '../../../../utils/speed-history';

type Direction = 'down' | 'up';

/** A limit much higher than the speeds would press the lines to the bottom. */
const MAX_LIMIT_TO_PEAK = 2;

/** Both speeds over the last minutes. The right edge is the last poll. */
@Component({
  selector: 'app-speed-graph',
  imports: [TranslatePipe],
  templateUrl: './speed-graph.html',
  styleUrl: './speed-graph.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpeedGraph {
  private readonly translate = inject(TranslateService);

  public readonly samples = input.required<readonly SpeedSample[]>();
  /** In bytes per second; 0 is no limit. */
  public readonly downLimit = input(0);
  public readonly upLimit = input(0);

  private readonly end = computed(() => this.samples().at(-1)?.at ?? 0);
  private readonly peaks = computed(() => {
    const visible = this.samples().filter((s) => s.at >= this.end() - HISTORY_MS);
    return {
      down: Math.max(0, ...visible.map((s) => s.down)),
      up: Math.max(0, ...visible.map((s) => s.up)),
    };
  });
  protected readonly peakText = computed(() => ({
    down: formatBytesPerSec(this.peaks().down),
    up: formatBytesPerSec(this.peaks().up),
  }));

  private readonly shownLimits = computed(() => {
    const peak = Math.max(this.peaks().down, this.peaks().up);
    return [
      { direction: 'down' as Direction, value: this.downLimit() },
      { direction: 'up' as Direction, value: this.upLimit() },
    ].filter(({ value }) => value > 0 && value <= peak * MAX_LIMIT_TO_PEAK);
  });
  protected readonly scale = computed(() =>
    speedScale(
      Math.max(this.peaks().down, this.peaks().up, ...this.shownLimits().map((l) => l.value)),
    ),
  );
  protected readonly ticks = computed(() =>
    this.scale().ticks.map(({ value, label }) => ({ label, y: this.y(value) })),
  );
  protected readonly limits = computed(() =>
    this.shownLimits().map(({ direction, value }) => ({
      direction,
      y: this.y(value),
      text: formatBytesPerSec(value),
    })),
  );

  protected readonly lines = computed(() => {
    const stretches = segments(this.samples());
    return (['down', 'up'] as const).map((direction) => ({
      direction,
      line: stretches.map((s) => this.path(s, direction)).join(''),
      area: stretches
        .map((s) => `${this.path(s, direction)}V100H${this.x(s[0]).toFixed(2)}Z`)
        .join(''),
    }));
  });

  /** Where the pointer is, from 0 on the left to 1 on the right. */
  private readonly pointer = signal<number | null>(null);
  protected readonly readout = computed(() => {
    const pointer = this.pointer();
    if (pointer === null || !this.samples().length) return null;
    const sample = sampleAt(this.samples(), this.end() - (1 - pointer) * HISTORY_MS);
    const x = sample ? Math.max(0, this.x(sample)) : pointer * 100;
    if (!sample) return { x, values: null };
    const { key, params } = ago(this.end() - sample.at);
    return {
      x,
      values: {
        ago: this.translate.instant(key, params) as string,
        down: formatBytesPerSec(sample.down),
        up: formatBytesPerSec(sample.up),
        downY: this.y(sample.down),
        upY: this.y(sample.up),
      },
    };
  });

  protected point(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!box.width) return;
    this.pointer.set(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
  }

  protected release(event: PointerEvent): void {
    // A mouse is still over the graph after a click.
    if (event.pointerType !== 'mouse') this.leave();
  }

  protected leave(): void {
    this.pointer.set(null);
  }

  private path(samples: readonly SpeedSample[], direction: Direction): string {
    const points = samples.map((s) => `${this.x(s).toFixed(2)} ${this.y(s[direction]).toFixed(2)}`);
    return `M${points.join('L')}`;
  }

  private x(sample: SpeedSample): number {
    return 100 - ((this.end() - sample.at) / HISTORY_MS) * 100;
  }

  private y(value: number): number {
    return 100 - (value / this.scale().top) * 100;
  }
}
