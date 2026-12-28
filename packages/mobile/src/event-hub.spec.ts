import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventHub } from './event-hub.js';

describe('createEventHub', () => {
  afterEach(() => vi.restoreAllMocks());

  it('delivers a copy after the current call', async () => {
    const hub = createEventHub<{ status: string }>('test');
    const seen: { status: string }[] = [];
    hub.subscribe((value) => seen.push(value));

    const job = { status: 'pending' };
    hub.emit(job);
    job.status = 'adding';
    expect(seen).toEqual([]);

    await Promise.resolve();
    expect(seen).toEqual([{ status: 'pending' }]);
  });

  it('gives every subscriber its own copy', async () => {
    const hub = createEventHub<{ n: number }>('test');
    const seen: { n: number }[] = [];
    hub.subscribe((value) => {
      value.n = 99;
    });
    hub.subscribe((value) => seen.push(value));
    hub.emit({ n: 1 });
    await Promise.resolve();
    expect(seen).toEqual([{ n: 1 }]);
  });

  it('a throwing handler does not stop the others', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hub = createEventHub<number>('poll');
    const error = new Error('broken');
    const second = vi.fn();
    hub.subscribe(() => {
      throw error;
    });
    hub.subscribe(second);
    hub.emit(1);
    await Promise.resolve();
    expect(second).toHaveBeenCalledWith(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('poll'), error);
  });

  it('an unsubscribed handler is not called', async () => {
    const hub = createEventHub<number>('test');
    const handler = vi.fn();
    const unsubscribe = hub.subscribe(handler);
    hub.emit(1);
    unsubscribe();
    await Promise.resolve();
    expect(handler).not.toHaveBeenCalled();
  });
});
