import { checkForUpdate } from '@bitbutler/core/releases.js';
import type { HostPlatform } from '@bitbutler/shared';
import { app, dialog, ipcMain, shell } from 'electron';
import { openLogsFolder } from '../logs-folder.js';
import { getWindowMode } from '../main-window.js';

export function registerElectronIpcHandlers(): void {
  ipcMain.handle('electron:is-dev', async () => isDev());
  ipcMain.handle('electron:open-external-url', async (_event, url: string) => openExternalUrl(url));
  ipcMain.handle('electron:open-path', async (_event, p: string) => openPath(p));
  ipcMain.handle('electron:show-item-in-folder', async (_event, p: string) => showItemInFolder(p));
  ipcMain.handle('electron:show-open-dialog', async (_event, defaultPath?: string) =>
    showOpenDialog(defaultPath),
  );
  ipcMain.handle('electron:get-platform', async () => getPlatform());
  ipcMain.handle('electron:check-for-update', async () => checkForUpdate(app.getVersion()));
  ipcMain.handle('electron:set-login-item', async (_event, settings: { openAtLogin: boolean }) =>
    setLoginItem(settings),
  );
  ipcMain.handle('electron:get-downloads-path', () => app.getPath('downloads'));
  ipcMain.on('electron:get-app-platform', (event) => {
    event.returnValue = getWindowMode() === 'desktop' ? 'desktop' : 'mobile';
  });
  ipcMain.on('electron:quit', () => app.quit());
  ipcMain.on('electron:open-logs-folder', () => openLogsFolder());
}

function getPlatform(): HostPlatform {
  return process.platform as HostPlatform;
}

function isDev(): boolean {
  return !app.isPackaged;
}

function openExternalUrl(url: string): void {
  void shell.openExternal(url);
}

function openPath(p: string): Promise<string> {
  return shell.openPath(p);
}

function showItemInFolder(p: string): void {
  shell.showItemInFolder(p);
}

async function showOpenDialog(defaultPath?: string): Promise<string | undefined> {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    ...(defaultPath ? { defaultPath } : {}),
  });
  return filePaths[0];
}

function setLoginItem({ openAtLogin }: { openAtLogin: boolean }): void {
  app.setLoginItemSettings({ openAtLogin });
}
