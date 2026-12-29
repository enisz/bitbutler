import { toQbError } from '@bitbutler/core/qb/errors.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import { start, stop } from '@bitbutler/core/qb/torrents.js';
import { speedLimitsMode, toggleSpeedLimitsMode } from '@bitbutler/core/qb/transfer.js';
import { Menu, Tray, app } from 'electron';
import path from 'node:path';
import { t } from './i18n.js';
import { getActiveServerId, getServerName } from './ipc/server.js';
import { getOsNotificationSettings } from './ipc/settings.js';
import { notify } from './notification.js';
import {
  LimitChangedError,
  getGlobalLimits,
  getRemovedLimit,
  onGlobalLimitsChange,
  refreshGlobalLimits,
  removeGlobalLimit,
  restoreGlobalLimit,
} from './qb/global-limits.js';
import type { LimitKind } from './qb/global-limits.js';

let tray: Tray | null = null;
let mainWindowRef: Electron.BrowserWindow | null = null;

/** Without the major version on it. Drawn by `scripts/logo.mjs`. */
function getTrayIconPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bitbutler-small.png');
  }
  return path.join(app.getAppPath(), 'packages', 'app', 'public', 'bitbutler-small.png');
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
    const reason =
      e instanceof LimitChangedError
        ? t('electron.tray.notification.limit-changed')
        : toQbError(e).message;
    notifyOutcome('error', failedTitle, `${serverName}\n${reason}`.trim());
  }
}

async function toggleAltSpeed(serverId: string): Promise<string> {
  const wasOn = await speedLimitsMode(serverId);
  await toggleSpeedLimitsMode(serverId);
  // The other set of limits is in use now. The switch itself is done, so a failure here is not its.
  await refreshGlobalLimits(serverId).catch((e: unknown) => {
    console.warn('[tray] Could not read the limits after the switch.', e);
  });
  return wasOn ? 'alt-speed-off' : 'alt-speed-on';
}

/** Bytes/s in the units the renderer uses, for example "5 MB/s". */
function formatSpeed(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${Number(value.toFixed(2))} ${units[unit]}/s`;
}

/** Removes the limit in use, or puts back the one that was removed while there is none. */
function limitItem(kind: LimitKind, connected: boolean): Electron.MenuItemConstructorOptions {
  const id = getActiveServerId();
  const limits = connected && id ? getGlobalLimits(id) : null;
  const alternative = limits?.alternative ?? false;
  const name = (alt: boolean): string => `${alt ? 'alt-' : ''}${kind}-limit`;
  const removed = id && limits?.[kind] === 0 ? getRemovedLimit(id, kind, alternative) : null;

  if (removed !== null) {
    return {
      label: `${t(`electron.tray.restore-${name(alternative)}`)} (${formatSpeed(removed)})`,
      enabled: connected,
      click: () =>
        trayAction(`${kind}-limit-restore-failed`, (serverId) =>
          restoreGlobalLimit(serverId, kind, alternative).then(
            () => `${name(alternative)}-restored`,
          ),
        ),
    };
  }
  return {
    label: t(`electron.tray.remove-${name(alternative)}`),
    enabled: connected,
    click: () =>
      trayAction(`${kind}-limit-failed`, (serverId) =>
        removeGlobalLimit(serverId, kind).then((before) => `${name(before.alternative)}-removed`),
      ),
  };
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
    limitItem('upload', connected),
    limitItem('download', connected),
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
  onGlobalLimitsChange(rebuildTrayMenu);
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
