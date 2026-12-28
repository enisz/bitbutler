import { describe, expect, it, vi } from 'vitest';
import { createLocalNetwork } from './local-network.js';

describe('createLocalNetwork', () => {
  const plugin = {
    getState: vi.fn(async () => ({ state: 'prompt' as const })),
    request: vi.fn(async () => ({ state: 'denied' as const })),
    openSettings: vi.fn(async () => undefined),
  };

  it('passes on the answers of the plugin', async () => {
    const network = createLocalNetwork(plugin);
    expect(await network.getState()).toBe('prompt');
    expect(await network.request()).toBe('denied');
    await network.openSettings();
    expect(plugin.openSettings).toHaveBeenCalledOnce();
  });

  it('does not stand in the way when the plugin fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    plugin.getState.mockRejectedValueOnce(new Error('no'));
    expect(await createLocalNetwork(plugin).getState()).toBe('granted');
    expect(error).toHaveBeenCalledOnce();
  });
});
