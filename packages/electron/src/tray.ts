import { Menu, Tray, app } from 'electron';
import path from 'node:path';
import { t } from './i18n.js';
import { getCookieJar } from './ipc/qbittorrent.js';
import { getActiveServerId, getServerName } from './ipc/server.js';
import { getOsNotificationSettings } from './ipc/settings.js';
import { notify } from './notification.js';
import { toQbError } from './qb/errors.js';
import { start, stop } from './qb/torrents.js';
import {
  setDownloadLimit,
  setUploadLimit,
  speedLimitsMode,
  toggleSpeedLimitsMode,
} from './qb/transfer.js';

let tray: Tray | null = null;
let mainWindowRef: Electron.BrowserWindow | null = null;

function getTrayIconPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bitbutler.png');
  }
  return path.join(app.getAppPath(), 'packages', 'app', 'public', 'bitbutler.png');
}

function showMainWindow({ maximize = true } = {}): void {
  const win = mainWindowRef;
  if (!win || win.isDestroyed()) return;

  win.show();
  if (win.isMinimized()) win.restore();

  if (maximize) {
    setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      win.maximize();
      win.focus();
    }, 50);
  } else {
    win.focus();
  }
}

function isConnected(): boolean {
  const id = getActiveServerId();
  return id !== null && getCookieJar().has(id);
}

function isWindowShown(): boolean {
  const win = mainWindowRef;
  return !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized();
}

function notifyOutcome(kind: 'success' | 'error', title: string, body: string): void {
  const settings = getOsNotificationSettings();
  if (!settings.enabled) return;
  if (kind === 'error' && !settings.errors) return;
  if (settings.onlyWhenMinimized && isWindowShown()) return;
  notify(t(`electron.tray.notification.${title}`), body);
}

/**
 * Runs a menu action on the active server and reports its outcome: the window is usually hidden
 * when the tray menu is used. `run` resolves to the notification title of what happened.
 */
async function trayAction(
  failedTitle: string,
  run: (serverId: string) => Promise<string>,
): Promise<void> {
  const id = getActiveServerId();
  if (!id) return;
  const serverName = getServerName(id) ?? '';
  try {
    notifyOutcome('success', await run(id), serverName);
  } catch (e) {
    console.error('[tray]', failedTitle, e);
    notifyOutcome('error', failedTitle, `${serverName}\n${toQbError(e).message}`.trim());
  }
}

async function toggleAltSpeed(serverId: string): Promise<string> {
  const wasOn = await speedLimitsMode(serverId);
  await toggleSpeedLimitsMode(serverId);
  return wasOn ? 'alt-speed-off' : 'alt-speed-on';
}

function buildContextMenu(): Electron.Menu {
  const connected = isConnected();

  return Menu.buildFromTemplate([
    { label: t('electron.tray.show'), click: () => showMainWindow({ maximize: true }) },
    { label: t('electron.tray.hide'), click: () => mainWindowRef?.hide() },
    { type: 'separator' },
    {
      label: t('electron.tray.start-all-torrents'),
      enabled: connected,
      click: () =>
        trayAction('start-failed', (id) => start(id, 'all').then(() => 'torrents-started')),
    },
    {
      label: t('electron.tray.stop-all-torrents'),
      enabled: connected,
      click: () =>
        trayAction('stop-failed', (id) => stop(id, 'all').then(() => 'torrents-stopped')),
    },
    { type: 'separator' },
    {
      label: t('electron.tray.remove-upload-limit'),
      enabled: connected,
      click: () =>
        trayAction('upload-limit-failed', (id) =>
          setUploadLimit(id, 0).then(() => 'upload-limit-removed'),
        ),
    },
    {
      label: t('electron.tray.remove-download-limit'),
      enabled: connected,
      click: () =>
        trayAction('download-limit-failed', (id) =>
          setDownloadLimit(id, 0).then(() => 'download-limit-removed'),
        ),
    },
    {
      label: t('electron.tray.toggle-alt-speed'),
      enabled: connected,
      click: () => trayAction('alt-speed-failed', toggleAltSpeed),
    },
    { type: 'separator' },
    {
      label: t('electron.tray.quit'),
      click: () => {
        tray?.destroy();
        tray = null;
        app.quit();
      },
    },
  ]);
}

export function rebuildTrayMenu(): void {
  if (!tray) return;
  tray.setContextMenu(buildContextMenu());
}

export function createTray(mainWindow: Electron.BrowserWindow): void {
  mainWindowRef = mainWindow;
  if (tray) return;

  tray = new Tray(getTrayIconPath());
  tray.setToolTip('BitButler');
  tray.setContextMenu(buildContextMenu());

  tray.on('click', () => {
    const win = mainWindowRef;
    if (!win || win.isDestroyed()) return;

    if (!win.isVisible() || win.isMinimized()) {
      showMainWindow({ maximize: true });
    } else {
      win.hide();
    }
  });
}
