// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followTheme } from './system-bars.js';

describe('followTheme', () => {
  const root = document.documentElement;
  const setStyle = vi.fn(async (_options: { style: string; bar?: string }) => undefined);
  const styles = () => setStyle.mock.calls.map(([options]) => options.style);
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  let stop: () => void;

  beforeEach(() => {
    setStyle.mockClear();
    root.setAttribute('data-bs-theme', 'dark');
    stop = followTheme(root, { setStyle });
  });

  afterEach(() => stop());

  it('starts with the current theme and follows it', async () => {
    root.setAttribute('data-bs-theme', 'light');
    await settle();
    expect(styles()).toEqual(['DARK', 'LIGHT']);
  });

  it('leaves the navigation bar alone', () => {
    expect(setStyle.mock.calls.map(([options]) => options.bar)).toEqual(['StatusBar']);
  });

  it('does nothing when the mode stays the same', async () => {
    root.setAttribute('data-bs-theme', 'dark');
    await settle();
    expect(styles()).toEqual(['DARK']);
  });

  it('only logs a failure', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setStyle.mockRejectedValueOnce(new Error('no'));
    root.setAttribute('data-bs-theme', 'light');
    await settle();
    expect(error).toHaveBeenCalledOnce();
  });
});
