import { PLATE_CENTER, WIDEST_NUMBER, majorOf, versionNumber } from './version-number';

const xs = (d: string) =>
  [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((pair) => parseFloat(pair[1]));

describe('majorOf', () => {
  it.each([
    ['3.0.0', 3],
    ['10.2.1', 10],
    ['3.0.0-beta.1', 3],
    ['v4.1.0', 4],
    ['', null],
    ['next', null],
    [null, null],
  ])('%s gives %s', (version, major) => {
    expect(majorOf(version)).toBe(major);
  });
});

describe('versionNumber', () => {
  it('keeps the full size for one digit', () => {
    expect(versionNumber(3).strokeWidth).toBe(11.5);
    expect(versionNumber(10).strokeWidth).toBeLessThan(16);
  });

  it.each([1, 3, 4, 8, 10, 20, 100])('puts %s in the middle of the plate', (major) => {
    const x = xs(versionNumber(major).d);
    const [left, right] = [Math.min(...x), Math.max(...x)];
    expect((left + right) / 2).toBeCloseTo(PLATE_CENTER, 0);
    expect(right - left).toBeLessThanOrEqual(WIDEST_NUMBER + 0.5);
  });

  it('has the shapes of every digit', () => {
    const shapes = (major: number) => versionNumber(major).d.split('M').length - 1;
    expect(shapes(10)).toBe(shapes(1) + shapes(0));
  });
});
