import { describe, expect, it } from 'vitest';
import { getCorePlatform, setCorePlatform } from './platform.js';
import { createFakePlatform } from './testing/fake-platform.js';

describe('core platform', () => {
  it('throws before a platform is set and returns the platform after', () => {
    expect(() => getCorePlatform()).toThrow('The core platform is not set.');

    const platform = createFakePlatform();
    setCorePlatform(platform);

    expect(getCorePlatform()).toBe(platform);
  });
});
