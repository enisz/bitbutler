import { describe, expect, it, vi } from 'vitest';
import { confirmsCopy } from './system-info.js';

describe('confirmsCopy', () => {
  it.each([
    [32, false],
    [33, true],
    [37, true],
  ])('on API level %i: %s', async (sdk, expected) => {
    expect(await confirmsCopy({ getInfo: async () => ({ sdk }) })).toBe(expected);
  });

  it('does not keep the app from starting when it fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await confirmsCopy({ getInfo: () => Promise.reject(new Error('no')) })).toBe(false);
    expect(error).toHaveBeenCalledOnce();
  });
});
