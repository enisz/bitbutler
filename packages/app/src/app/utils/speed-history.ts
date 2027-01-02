/** The speeds of the server at one poll, in bytes per second. */
export interface SpeedSample {
  at: number;
  down: number;
  up: number;
  /** How often the app was polling at that time, in milliseconds. */
  interval: number;
}

export interface SpeedScale {
  /** The value at the top of the graph, in bytes per second. */
  top: number;
  unit: string;
  ticks: { value: number; label: string }[];
}

export const HISTORY_MS = 5 * 60 * 1000;
const AVERAGE_MS = 60 * 1000;
const UNITS = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s'];

/** Adds a sample and drops what is out of the window; one older one stays, for the line to its edge. */
export function addSample(samples: readonly SpeedSample[], sample: SpeedSample): SpeedSample[] {
  const last = samples.at(-1);
  // The clock was set back.
  if (last && sample.at < last.at) return [sample];
  if (last && sample.at === last.at) return [...samples.slice(0, -1), sample];
  const first = samples.findIndex((s) => s.at >= sample.at - HISTORY_MS);
  return first < 0 ? [sample] : [...samples.slice(Math.max(0, first - 1)), sample];
}

/** Whether polls are missing between two neighbors: it was paused, or there was no connection. */
function isGap(a: SpeedSample, b: SpeedSample): boolean {
  return b.at - a.at > 3 * Math.max(a.interval, b.interval);
}

/** The stretches without a gap. */
export function segments(samples: readonly SpeedSample[]): SpeedSample[][] {
  const out: SpeedSample[][] = [];
  samples.forEach((sample, i) => {
    if (i === 0 || isGap(samples[i - 1], sample)) out.push([sample]);
    else out.at(-1)!.push(sample);
  });
  return out;
}

/** The sample nearest to a time; null in a gap and where there is no history. */
export function sampleAt(samples: readonly SpeedSample[], at: number): SpeedSample | null {
  const next = samples.findIndex((s) => s.at >= at);
  if (next < 0) return null;
  const after = samples[next];
  if (after.at === at) return after;
  const before = samples[next - 1];
  if (!before || isGap(before, after)) return null;
  return at - before.at < after.at - at ? before : after;
}

/** The average download speed of the last minute. */
export function averageDown(samples: readonly SpeedSample[]): number {
  const last = samples.at(-1);
  if (!last) return 0;
  const recent = samples.filter((s) => s.at > last.at - AVERAGE_MS);
  return recent.reduce((sum, s) => sum + s.down, 0) / recent.length;
}

/** A round scale that has room for `max`. */
export function speedScale(max: number): SpeedScale {
  const highest = Math.max(max, 1024);
  const power = Math.min(UNITS.length - 1, Math.floor(Math.log2(highest) / 10));
  const unit = 1024 ** power;
  const half = highest / unit / 2;
  const magnitude = 10 ** Math.floor(Math.log10(half));
  const step = [5, 2.5, 2, 1].map((n) => n * magnitude).find((n) => n <= half) ?? magnitude;
  const ticks = [];
  for (let i = 0; i * step * unit <= highest; i++) {
    ticks.push({ value: i * step * unit, label: String(Number((i * step).toPrecision(4))) });
  }
  return { top: highest * 1.08, unit: UNITS[power], ticks };
}
