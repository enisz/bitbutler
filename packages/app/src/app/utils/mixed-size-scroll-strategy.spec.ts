import { MixedSizeScrollStrategy } from './mixed-size-scroll-strategy';

describe('MixedSizeScrollStrategy', () => {
  // A heading (44) and nine cards (96), a hundred times.
  const sizes = Array.from({ length: 1000 }, (_, i) => (i % 10 === 0 ? 44 : 96));
  const block = 44 + 9 * 96;
  let scrollTop: number;
  let length: number;
  const viewport = {
    getViewportSize: () => 600,
    measureScrollOffset: () => scrollTop,
    getDataLength: () => length,
    setTotalContentSize: vi.fn(),
    setRenderedRange: vi.fn(),
    setRenderedContentOffset: vi.fn(),
    scrollToOffset: vi.fn(),
  };
  let strategy: MixedSizeScrollStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    scrollTop = 0;
    length = sizes.length;
    strategy = new MixedSizeScrollStrategy();
    strategy.attach(viewport as never);
    strategy.setSizes(sizes);
  });

  const range = () => viewport.setRenderedRange.mock.lastCall![0];

  it('knows the height of everything', () => {
    expect(viewport.setTotalContentSize).toHaveBeenLastCalledWith(100 * block);
  });

  it('renders what is visible and a little around it', () => {
    expect(range().start).toBe(0);
    scrollTop = 50 * block;
    strategy.onContentScrolled();
    const { start, end } = range();
    expect(strategy.offsetOf(start)).toBeLessThanOrEqual(scrollTop - 300);
    expect(strategy.offsetOf(end)).toBeGreaterThanOrEqual(scrollTop + 600 + 300);
    expect(end - start).toBeLessThan(20);
    expect(viewport.setRenderedContentOffset).toHaveBeenLastCalledWith(strategy.offsetOf(start));
  });

  it('reaches the last row', () => {
    scrollTop = 100 * block - 600;
    strategy.onContentScrolled();
    expect(range().end).toBe(1000);
  });

  it('shows the end of a list that got shorter', () => {
    scrollTop = 90 * block;
    length = 10;
    strategy.setSizes(sizes.slice(0, 10));
    expect(range()).toEqual({ start: 0, end: 10 });
    length = 0;
    strategy.setSizes([]);
    expect(range()).toEqual({ start: 0, end: 0 });
  });

  it('scrolls to a row', () => {
    strategy.scrollToIndex(11, 'auto');
    expect(viewport.scrollToOffset).toHaveBeenCalledWith(block + 44, 'auto');
  });

  it('tells the first visible row once', () => {
    const seen: number[] = [];
    strategy.scrolledIndexChange.subscribe((index) => seen.push(index));
    for (scrollTop of [10, 20, 50]) strategy.onContentScrolled();
    expect(seen).toEqual([0, 1]);
  });
});
