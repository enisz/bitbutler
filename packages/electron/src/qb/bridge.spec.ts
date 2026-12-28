import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerQbBridgeHandlers } from './bridge.js';

const ipcHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>());
const mockDispatch = vi.hoisted(() => vi.fn());

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, handler);
    }),
  },
}));
vi.mock('@bitbutler/core/qb/dispatch.js', () => ({ dispatchQbCall: mockDispatch }));

describe('registerQbBridgeHandlers', () => {
  beforeEach(() => {
    ipcHandlers.clear();
    registerQbBridgeHandlers();
  });

  it('passes qb:call to the dispatcher and returns its result', async () => {
    mockDispatch.mockResolvedValue({ ok: true, data: 1 });

    const result = await ipcHandlers.get('qb:call')!(null, 'torrents.tags', ['s1']);

    expect(mockDispatch).toHaveBeenCalledWith('torrents.tags', ['s1']);
    expect(result).toEqual({ ok: true, data: 1 });
  });
});
