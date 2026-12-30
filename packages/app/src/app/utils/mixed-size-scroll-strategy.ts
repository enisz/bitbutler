import type { CdkVirtualScrollViewport, VirtualScrollStrategy } from '@angular/cdk/scrolling';
import { Subject, distinctUntilChanged } from 'rxjs';

/** What is rendered above and below the visible part. */
const BUFFER_PX = 300;

/** A virtual scroll whose rows have known, but not equal heights. */
export class MixedSizeScrollStrategy implements VirtualScrollStrategy {
  private readonly index$ = new Subject<number>();
  public readonly scrolledIndexChange = this.index$.pipe(distinctUntilChanged());

  private viewport: CdkVirtualScrollViewport | null = null;
  /** The top of each row, then the bottom of the last one. */
  private offsets: number[] = [0];

  public setSizes(sizes: readonly number[]): void {
    const offsets = [0];
    for (const size of sizes) offsets.push(offsets[offsets.length - 1] + size);
    this.offsets = offsets;
    this.update();
  }

  public offsetOf(index: number): number {
    return this.offsets[Math.max(0, Math.min(index, this.offsets.length - 1))];
  }

  public attach(viewport: CdkVirtualScrollViewport): void {
    this.viewport = viewport;
    this.update();
  }

  public detach(): void {
    this.index$.complete();
    this.viewport = null;
  }

  public onContentScrolled(): void {
    this.updateRange();
  }

  public onDataLengthChanged(): void {
    this.update();
  }

  public onContentRendered(): void {
    /* The sizes are known in advance. */
  }

  public onRenderedOffsetChanged(): void {
    /* Only this strategy sets the offset. */
  }

  public scrollToIndex(index: number, behavior: ScrollBehavior): void {
    this.viewport?.scrollToOffset(this.offsetOf(index), behavior);
  }

  private get total(): number {
    return this.offsets[this.offsets.length - 1];
  }

  private update(): void {
    this.viewport?.setTotalContentSize(this.total);
    this.updateRange();
  }

  private updateRange(): void {
    const viewport = this.viewport;
    if (!viewport) return;
    const height = viewport.getViewportSize();
    // A list that got shorter can still be scrolled below its new end.
    const top = Math.max(0, Math.min(viewport.measureScrollOffset(), this.total - height));
    const count = Math.min(viewport.getDataLength(), this.offsets.length - 1);
    const start = Math.min(this.indexAt(top - BUFFER_PX), count);
    const end = Math.min(this.indexAt(top + height + BUFFER_PX) + 1, count);
    viewport.setRenderedRange({ start, end });
    viewport.setRenderedContentOffset(this.offsets[start]);
    this.index$.next(this.indexAt(top));
  }

  /** The row at this height, found by halving. */
  private indexAt(offset: number): number {
    let low = 0;
    let high = Math.max(0, this.offsets.length - 2);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (this.offsets[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  }
}
