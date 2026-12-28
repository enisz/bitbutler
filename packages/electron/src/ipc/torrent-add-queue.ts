import {
  dismissTorrentAddJob,
  enqueueTorrentAdd,
  listTorrentAddJobs,
  retryTorrentAddJob,
} from '@bitbutler/core/qb/add-queue.js';
import type { TorrentAddJobPayload } from '@bitbutler/shared';
import { ipcMain } from 'electron';

export function registerTorrentAddQueueHandlers(): void {
  ipcMain.handle('qb:enqueueTorrentAdd', (_evt, payload: TorrentAddJobPayload) =>
    enqueueTorrentAdd(payload),
  );
  ipcMain.handle('qb:listTorrentAddJobs', () => listTorrentAddJobs());
  ipcMain.handle('qb:retryTorrentAddJob', (_evt, jobId: string) => retryTorrentAddJob(jobId));
  ipcMain.handle('qb:dismissTorrentAddJob', (_evt, jobId: string) => dismissTorrentAddJob(jobId));
}
