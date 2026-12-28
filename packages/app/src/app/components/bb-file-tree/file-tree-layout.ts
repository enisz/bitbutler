import { CdkVirtualScrollViewport, VirtualScrollStrategy } from '@angular/cdk/scrolling';
import { Subject, distinctUntilChanged } from 'rxjs';

/** Wide rows: one line each. */
export const ROW_HEIGHT = 36;

/**
 * Narrow cards. The template sets these sizes exactly (see the scss), so a card's height follows
 * from the number of lines its name takes.
 */
export const CARD = {
  /** Space under every card. */
  gap: 6,
  paddingY: 8,
  paddingX: 10,
  /** Chevron, checkbox and icon in front of the name, with their gaps. */
  lead: 84,
  /** A file card has no chevron: its 22px and one 6px gap. */
  noToggle: 28,
  indent: 12,
  nameLine: 20,
  /** The progress bar with the space above it. */
  progress: 10,
  /** The "priority - size - percent" line with the space above it. */
  meta: 22,
} as const;

/** Width of a piece of text in px, in the font of the names. */
export type MeasureText = (text: string) => number;

/**
 * How many lines a name takes when it may break between any two characters, as the cards allow
 * (`overflow-wrap: anywhere`). Measured per character, so it is close but not exact (no kerning).
 */
export function lineCount(text: string, width: number, measure: MeasureText): number {
  if (!text || width <= 0) return 1;
  let lines = 1;
  let used = 0;
  for (const char of text) {
    const w = measure(char);
    if (used > 0 && used + w > width) {
      lines++;
      used = 0;
    }
    used += w;
  }
  return lines;
}

/** Height of a narrow card for a name of `lines` lines. */
export function cardHeight(lines: number, withProgress: boolean): number {
  return (
    CARD.gap +
    CARD.paddingY * 2 +
    lines * CARD.nameLine +
    (withProgress ? CARD.progress : 0) +
    CARD.meta
  );
}

/** Width the name gets in a narrow card at a tree depth. */
export function cardNameWidth(containerWidth: number, depth: number, isFile = false): number {
  const lead = isFile ? CARD.lead - CARD.noToggle : CARD.lead;
  return containerWidth - depth * CARD.indent - CARD.paddingX * 2 - lead;
}

/**
 * Measures characters with a canvas in the given font, caching each character. Falls back to an
 * average width where there is no canvas (tests).
 */
export function canvasMeasure(font: string, fallback = 8): MeasureText {
  const context =
    typeof document !== 'undefined' ? document.createElement('canvas').getContext?.('2d') : null;
  if (context) context.font = font;
  const cache = new Map<string, number>();
  return (text: string) => {
    let width = 0;
    for (const char of text) {
      let w = cache.get(char);
      if (w === undefined) {
        w = context ? context.measureText(char).width : fallback;
        cache.set(char, w);
      }
      width += w;
    }
    return width;
  };
}

/**
 * Virtual scrolling for rows of different heights. The sizes are set from outside, one per item,
 * whenever the list or the layout changes.
 */
export class VariableSizeScrollStrategy implements VirtualScrollStrategy {
  private readonly index = new Subject<number>();
  public readonly scrolledIndexChange = this.index.pipe(distinctUntilChanged());

  private viewport: CdkVirtualScrollViewport | null = null;
  /** offsets[i] is the top of item i; offsets[n] is the total height. */
  private offsets: number[] = [0];

  constructor(private readonly bufferPx = 400) {}

  public attach(viewport: CdkVirtualScrollViewport): void {
    this.viewport = viewport;
    this.update();
  }

  public detach(): void {
    this.viewport = null;
  }

  public setSizes(sizes: readonly number[]): void {
    const offsets = new Array<number>(sizes.length + 1);
    offsets[0] = 0;
    for (let i = 0; i < sizes.length; i++) offsets[i + 1] = offsets[i] + sizes[i];
    this.offsets = offsets;
    this.update();
  }

  /** The top of an item, in px from the start of the list. */
  public offsetOf(index: number): number {
    return this.offsets[Math.max(0, Math.min(index, this.offsets.length - 1))];
  }

  /** The item at a position: the last one starting at or above it. */
  public indexAt(offset: number): number {
    const last = this.offsets.length - 2;
    if (last < 0) return 0;
    let low = 0;
    let high = last;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.offsets[mid] <= offset) low = mid;
      else high = mid - 1;
    }
    return low;
  }

  public onContentScrolled(): void {
    this.update();
  }

  public onDataLengthChanged(): void {
    this.update();
  }

  public onContentRendered(): void {}

  public onRenderedOffsetChanged(): void {}

  public scrollToIndex(index: number, behavior: ScrollBehavior): void {
    this.viewport?.scrollToOffset(this.offsetOf(index), behavior);
  }

  private update(): void {
    const viewport = this.viewport;
    if (!viewport) return;

    const count = Math.min(viewport.getDataLength(), this.offsets.length - 1);
    viewport.setTotalContentSize(this.offsets[count]);
    if (count === 0) {
      viewport.setRenderedRange({ start: 0, end: 0 });
      viewport.setRenderedContentOffset(0);
      return;
    }

    const scrolled = viewport.measureScrollOffset();
    const height = viewport.getViewportSize();
    const start = this.indexAt(Math.max(0, scrolled - this.bufferPx));
    const end = Math.min(count, this.indexAt(scrolled + height + this.bufferPx) + 1);

    viewport.setRenderedRange({ start, end });
    viewport.setRenderedContentOffset(this.offsets[start]);
    this.index.next(this.indexAt(scrolled));
  }
}
