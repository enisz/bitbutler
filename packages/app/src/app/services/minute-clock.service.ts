import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const MINUTE_MS = 60_000;

/** The time, for what depends on it on the screen. It changes once a minute. */
@Injectable({ providedIn: 'root' })
export class MinuteClockService {
  private readonly _now = signal(startOfMinute());
  /** The start of the current minute, in milliseconds. */
  public readonly now = this._now.asReadonly();

  constructor() {
    const timer = setInterval(() => this._now.set(startOfMinute()), MINUTE_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

function startOfMinute(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}
