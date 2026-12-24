import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import {
  CARD,
  VariableSizeScrollStrategy,
  cardHeight,
  cardNameWidth,
  lineCount,
} from './file-tree-layout';

const tenPx = (text: string) => text.length * 10;

describe('lineCount', () => {
  it('fits a short name on one line', () => {
    expect(lineCount('abc', 100, tenPx)).toBe(1);
  });

  it('breaks between any two characters, as the cards do', () => {
    // 25 characters of 10px in 100px: 10 + 10 + 5
    expect(lineCount('Dexter.Resurrection.S02E0', 100, tenPx)).toBe(3);
  });

  it('counts a name that exactly fills its lines without an extra one', () => {
    expect(lineCount('a'.repeat(20), 100, tenPx)).toBe(2);
  });

  it('is one line for an empty name or before the layout has a width', () => {
    expect(lineCount('', 100, tenPx)).toBe(1);
    expect(lineCount('abc', 0, tenPx)).toBe(1);
  });
});

describe('card geometry', () => {
  it('grows by one name line per line', () => {
    expect(cardHeight(3, true) - cardHeight(2, true)).toBe(CARD.nameLine);
  });

  it('leaves out the progress bar where there is none', () => {
    expect(cardHeight(1, true) - cardHeight(1, false)).toBe(CARD.progress);
  });

  it('gives deeper cards less room for the name', () => {
    expect(cardNameWidth(400, 0) - cardNameWidth(400, 2)).toBe(2 * CARD.indent);
  });

  it('gives a file card the room of the chevron it does not have', () => {
    expect(cardNameWidth(400, 1, true) - cardNameWidth(400, 1)).toBe(CARD.noToggle);
  });
});

describe('VariableSizeScrollStrategy', () => {
  const fakeViewport = (dataLength: number, scrolled = 0, height = 100) => ({
    getDataLength: () => dataLength,
    measureScrollOffset: () => scrolled,
    getViewportSize: () => height,
    setTotalContentSize: vi.fn(),
    setRenderedRange: vi.fn(),
    setRenderedContentOffset: vi.fn(),
    scrollToOffset: vi.fn(),
  });

  it('sets the total height from the sizes', () => {
    const strategy = new VariableSizeScrollStrategy(0);
    const viewport = fakeViewport(3);
    strategy.attach(viewport as unknown as CdkVirtualScrollViewport);

    strategy.setSizes([10, 50, 20]);

    expect(viewport.setTotalContentSize).toHaveBeenLastCalledWith(80);
  });

  it('renders only the items in view, offset to the first one', () => {
    const strategy = new VariableSizeScrollStrategy(0);
    const viewport = fakeViewport(5, 60, 40); // shows 60..100
    strategy.attach(viewport as unknown as CdkVirtualScrollViewport);

    strategy.setSizes([50, 50, 50, 50, 50]);

    expect(viewport.setRenderedRange).toHaveBeenLastCalledWith({ start: 1, end: 3 });
    expect(viewport.setRenderedContentOffset).toHaveBeenLastCalledWith(50);
  });

  it('finds the item at a position', () => {
    const strategy = new VariableSizeScrollStrategy(0);
    strategy.setSizes([10, 50, 20]);

    expect(strategy.indexAt(0)).toBe(0);
    expect(strategy.indexAt(9)).toBe(0);
    expect(strategy.indexAt(10)).toBe(1);
    expect(strategy.indexAt(79)).toBe(2);
    expect(strategy.indexAt(500)).toBe(2);
  });

  it('scrolls to the top of an item', () => {
    const strategy = new VariableSizeScrollStrategy(0);
    const viewport = fakeViewport(3);
    strategy.attach(viewport as unknown as CdkVirtualScrollViewport);
    strategy.setSizes([10, 50, 20]);

    strategy.scrollToIndex(2, 'auto');

    expect(viewport.scrollToOffset).toHaveBeenCalledWith(60, 'auto');
  });

  it('renders nothing for an empty list', () => {
    const strategy = new VariableSizeScrollStrategy(0);
    const viewport = fakeViewport(0);
    strategy.attach(viewport as unknown as CdkVirtualScrollViewport);

    strategy.setSizes([]);

    expect(viewport.setRenderedRange).toHaveBeenLastCalledWith({ start: 0, end: 0 });
  });
});
