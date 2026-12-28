/** A ResizeObserver stand-in for jsdom: tests resize observed elements by hand. */
export class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];

  readonly observed = new Set<Element>();
  disconnected = false;

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.add(target);
  }

  unobserve(target: Element): void {
    this.observed.delete(target);
  }

  disconnect(): void {
    this.disconnected = true;
    this.observed.clear();
  }

  resize(width: number): void {
    const entries = [...this.observed].map(
      (target) =>
        ({
          target,
          contentRect: { width },
          borderBoxSize: [{ inlineSize: width, blockSize: 0 }],
        }) as unknown as ResizeObserverEntry,
    );
    this.callback(entries, this as unknown as ResizeObserver);
  }

  /** Resizes every element under observation. */
  static resizeAll(width: number): void {
    for (const observer of FakeResizeObserver.instances) observer.resize(width);
  }

  /** Installs the fake globally; returns a function restoring the original. */
  static install(): () => void {
    const original = globalThis.ResizeObserver;
    FakeResizeObserver.instances = [];
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    return () => {
      globalThis.ResizeObserver = original;
    };
  }
}
