import { DestroyRef, ElementRef, Signal, computed, inject, signal } from '@angular/core';

/**
 * The width of an element as a signal. Narrow layouts follow this (the container), not the form
 * factor, so a narrow window or modal gets the same result as a phone. Call in an injection context.
 */
export function observeWidth(target: ElementRef<HTMLElement> | HTMLElement): Signal<number> {
  const element = target instanceof ElementRef ? target.nativeElement : target;
  const width = signal(element.getBoundingClientRect().width);

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      width.set(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
    });
    observer.observe(element);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  return width.asReadonly();
}

/** True below the threshold. A width of 0 means "not laid out yet" and is never narrow. */
export function isNarrow(width: Signal<number>, threshold: number): Signal<boolean> {
  return computed(() => width() > 0 && width() < threshold);
}
