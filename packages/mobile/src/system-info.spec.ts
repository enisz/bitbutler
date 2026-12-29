import { describe, expect, it, vi } from 'vitest';
import { confirmsCopy, readSystemInfo } from './system-info.js';

const info = { sdk: 37, version: '2.0.6', developer: false };

describe('system info', () => {
  it('does not keep the app from starting when it cannot be read', async () => {
    expect(await readSystemInfo({ getInfo: async () => info })).toEqual(info);

    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await readSystemInfo({ getInfo: () => Promise.reject(new Error('no')) })).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });

  it.each([
    [32, false],
    [33, true],
    [37, true],
  ])('on API level %i the system confirms a copy: %s', (sdk, expected) => {
    expect(confirmsCopy({ ...info, sdk })).toBe(expected);
    expect(confirmsCopy(null)).toBe(false);
  });
});
