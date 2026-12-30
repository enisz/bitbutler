import { TestBed } from '@angular/core/testing';
import { MinuteClockService } from './minute-clock.service';

describe('MinuteClockService', () => {
  afterEach(() => vi.useRealTimers());

  it('gives the start of the minute and stops with the app', () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 5, 10, 30, 42) });
    const clock = TestBed.inject(MinuteClockService);
    expect(clock.now()).toBe(new Date(2026, 0, 5, 10, 30).getTime());
    vi.advanceTimersByTime(60_000);
    expect(clock.now()).toBe(new Date(2026, 0, 5, 10, 31).getTime());
    TestBed.resetTestingModule();
    expect(vi.getTimerCount()).toBe(0);
  });
});
