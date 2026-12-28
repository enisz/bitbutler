import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTorrentAddQueueHandlers } from './torrent-add-queue.js';

const ipcHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>());
const queue = vi.hoisted(() => ({
  enqueueTorrentAdd: vi.fn(),
  listTorrentAddJobs: vi.fn(),
  retryTorrentAddJob: vi.fn(),
  dismissTorrentAddJob: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, handler);
    }),
  },
}));
vi.mock('@bitbutler/core/qb/add-queue.js', () => queue);

describe('registerTorrentAddQueueHandlers', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    ipcHandlers.clear();
    registerTorrentAddQueueHandlers();
  });

  it.each([
    ['qb:enqueueTorrentAdd', 'enqueueTorrentAdd', [{ serverId: 's1' }]],
    ['qb:listTorrentAddJobs', 'listTorrentAddJobs', []],
    ['qb:retryTorrentAddJob', 'retryTorrentAddJob', ['j1']],
    ['qb:dismissTorrentAddJob', 'dismissTorrentAddJob', ['j1']],
  ] as const)('passes %s to the queue', async (channel, fn, args) => {
    queue[fn].mockReturnValue('result');

    const result = await ipcHandlers.get(channel)!(null, ...args);

    expect(queue[fn]).toHaveBeenCalledWith(...args);
    expect(result).toBe('result');
  });
});
