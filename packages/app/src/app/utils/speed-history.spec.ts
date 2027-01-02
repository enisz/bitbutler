import {
  HISTORY_MS,
  SpeedSample,
  addSample,
  averageDown,
  sampleAt,
  segments,
  speedScale,
} from './speed-history';

const at = (ms: number, down = 0, interval = 2000): SpeedSample => ({
  at: ms,
  down,
  up: 0,
  interval,
});

describe('speed history', () => {
  it('keeps the window and one sample before it', () => {
    let samples: SpeedSample[] = [];
    for (const time of [1, 2, 3]) samples = addSample(samples, at(time));
    samples = addSample(samples, at(HISTORY_MS + 3));
    expect(samples.map((s) => s.at)).toEqual([2, 3, HISTORY_MS + 3]);
  });

  it('starts over after a long time, and when the clock was set back', () => {
    expect(addSample([at(1)], at(HISTORY_MS * 3))).toHaveLength(1);
    expect(addSample([at(1000)], at(500)).map((s) => s.at)).toEqual([500]);
  });

  it('has one sample per moment', () => {
    expect(addSample([at(1), at(5, 1)], at(5, 2)).map((s) => s.down)).toEqual([0, 2]);
  });

  it('breaks the line where polls are missing, but not at a slower polling', () => {
    const samples = [at(0), at(2000), at(20000), at(22000)];
    expect(segments(samples).map((s) => s.length)).toEqual([2, 2]);
    expect(segments([at(0, 0, 10000), at(10000, 0, 10000), at(20000)])).toHaveLength(1);
    expect(segments([])).toEqual([]);
  });

  it('finds the nearest sample, and nothing in a gap or outside', () => {
    const samples = [at(1000), at(3000), at(20000)];
    expect(sampleAt(samples, 1900)?.at).toBe(1000);
    expect(sampleAt(samples, 2100)?.at).toBe(3000);
    expect(sampleAt(samples, 20000)?.at).toBe(20000);
    expect(sampleAt(samples, 10000)).toBeNull();
    expect(sampleAt(samples, 500)).toBeNull();
    expect(sampleAt(samples, 20001)).toBeNull();
  });

  it('averages the last minute only', () => {
    expect(averageDown([at(0, 9000), at(61000, 100), at(63000, 300)])).toBe(200);
    expect(averageDown([])).toBe(0);
  });

  it('makes a round scale in the fitting unit', () => {
    const scale = speedScale(9.5 * 1024 ** 2);
    expect(scale.unit).toBe('MB/s');
    expect(scale.ticks.map((t) => t.label)).toEqual(['0', '2.5', '5', '7.5']);
    expect(scale.top).toBeGreaterThan(9.5 * 1024 ** 2);
    expect(speedScale(0).unit).toBe('KB/s');
    expect(speedScale(300 * 1024).ticks.map((t) => t.label)).toEqual(['0', '100', '200', '300']);
  });
});
