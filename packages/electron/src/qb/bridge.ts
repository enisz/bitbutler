import { dispatchQbCall } from '@bitbutler/core/qb/dispatch.js';
import { ipcMain } from 'electron';

export function registerQbBridgeHandlers(): void {
  ipcMain.handle('qb:call', async (_event, method: unknown, args: unknown) =>
    dispatchQbCall(method, args),
  );
}
