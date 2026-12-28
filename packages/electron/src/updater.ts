import type { UpdateCapability, UpdaterEvent } from '@bitbutler/shared';
import { CancellationError, CancellationToken } from 'builder-util-runtime';
import { app, ipcMain } from 'electron';
import electronUpdaterPkg from 'electron-updater';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { t } from './i18n.js';
import { getMainWindow } from './main.js';

// electron-updater is a CommonJS module that exports `autoUpdater` via a
// getter (Object.defineProperty), which Node's ESM/CJS interop cannot
// statically resolve as a named export - importing it directly throws
// "SyntaxError: Named export 'autoUpdater' not found" at runtime (mocked
// unit tests don't catch this since they replace the module entirely).
// Importing the default and destructuring at runtime works around it.
const { autoUpdater } = electronUpdaterPkg;

const QUIT_AND_INSTALL_DELAY_MS = 1200;

let downloadCancellationToken: CancellationToken | null = null;

export function registerUpdaterIpcHandlers(): void {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    sendUpdaterEvent({ status: 'checking' });
  });

  autoUpdater.on('update-available', () => {
    downloadCancellationToken = new CancellationToken();
    autoUpdater.downloadUpdate(downloadCancellationToken).catch((error: unknown) => {
      // A user-initiated cancel is already reported via the 'update-cancelled'
      // event below, and any other failure already reaches the renderer via the
      // 'error' event handler - this catch exists only so the rejection itself
      // doesn't surface as an unhandled promise rejection. Still log non-cancel
      // failures explicitly so they land in the logs table.
      if (!(error instanceof CancellationError)) {
        console.error('Download failed:', error);
      }
    });
  });

  autoUpdater.on('update-cancelled', () => {
    downloadCancellationToken = null;
    sendUpdaterEvent({ status: 'idle' });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdaterEvent({
      status: 'error',
      message: t('pages.settings.tab.updates.status.no-update-available'),
    });
  });

  // NSIS installers are unsigned until SignPath Foundation signing lands, so
  // Windows Defender SmartScreen can still block or delay the downloaded
  // update installer even though quitAndInstall() launches it programmatically
  // rather than via a user double-click. A stalled or failed automatic
  // install on Windows is an expected risk here, not necessarily a bug.
  autoUpdater.on(
    'download-progress',
    (progress: { percent: number; transferred: number; total: number }) => {
      sendUpdaterEvent({
        status: 'downloading',
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
      });
    },
  );

  autoUpdater.on('update-downloaded', () => {
    sendUpdaterEvent({ status: 'downloaded' });
    // isForceRunAfter is only honored by electron-updater when isSilent is also true -
    // both must be passed explicitly to keep the existing "relaunch after install" behavior
    // while skipping the NSIS installer wizard.
    setTimeout(() => autoUpdater.quitAndInstall(true, true), QUIT_AND_INSTALL_DELAY_MS);
  });

  autoUpdater.on('error', (error: unknown) => {
    sendUpdaterEvent({ status: 'error', message: sanitizeError(error) });
  });

  ipcMain.handle('updater:get-capability', async () => getUpdateCapability());

  ipcMain.handle('updater:update-now', async () => {
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      sendUpdaterEvent({ status: 'error', message: sanitizeError(error) });
    }
  });

  ipcMain.handle('updater:cancel-download', async () => {
    downloadCancellationToken?.cancel();
  });
}

function getUpdateCapability(): UpdateCapability {
  if (!app.isPackaged) {
    // Development only: lets the Updates pane be checked without a packaged build.
    const override = process.env.BB_UPDATE_MODE;
    const mode =
      override === 'self' || override === 'download' || override === 'none' ? override : 'none';
    return { mode, installKind: 'development' };
  }

  if (process.platform === 'linux') {
    if (process.env.APPIMAGE) {
      return { mode: 'self', installKind: 'appimage' };
    }

    // The snap store updates it.
    if (process.env.SNAP) {
      return { mode: 'none', installKind: 'snap' };
    }

    // Deb/rpm builds carry a `package-type` marker file next to the app resources -
    // the same file electron-updater itself reads (in doLoadAutoUpdater()) to pick
    // DebUpdater/RpmUpdater at runtime instead of AppImageUpdater. Checking it here
    // keeps the "check for update" UI in sync with what electron-updater will
    // actually do. path.posix is explicit for the same determinism reason as the
    // Windows branch above.
    //
    // Both installers always shell out through pkexec (or a gksudo/kdesudo/beesu/sudo
    // fallback) since the install directory is root-owned, so this path is never
    // silent, and electron-builder doesn't sign Linux packages, so it's never
    // signature-verified either - acceptable trade-offs for a desktop app the user
    // is actively sitting at, not a headless service.
    const packageTypePath = path.posix.join(process.resourcesPath, 'package-type');
    const packageType = existsSync(packageTypePath)
      ? readFileSync(packageTypePath, 'utf8').trim()
      : null;
    if (packageType === 'deb' || packageType === 'rpm') {
      return { mode: 'self', installKind: packageType };
    }
    return { mode: 'download', installKind: 'archive' };
  }

  if (process.platform === 'win32') {
    // Use path.win32 explicitly (not the bare dirname/join re-exports) so this
    // resolves the same Windows-style path deterministically no matter which
    // OS actually runs the code - Node's default path module picks its
    // posix/win32 implementation from the real host platform, not the
    // process.platform value checked above.
    //
    // This app packages Windows builds with electron-builder's NSIS target
    // (not Squirrel.Windows), which writes an uninstaller - "Uninstall
    // BitButler.exe" - into the install directory next to the app exe. A
    // portable exe or a zip extraction never gets this file, so checking for
    // it correctly separates "can self-update" (NSIS install) from "cannot"
    // (portable/zip) across all three Windows distribution forms.
    const uninstallerPath = path.win32.join(
      path.win32.dirname(process.execPath),
      'Uninstall BitButler.exe',
    );
    if (existsSync(uninstallerPath)) {
      return { mode: 'self', installKind: 'nsis' };
    }
    // Set by electron-builder's portable launcher; a zip extraction has no marker of its own.
    const installKind = process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'zip';
    return { mode: 'download', installKind };
  }

  return { mode: 'download', installKind: 'unknown' };
}

function sendUpdaterEvent(event: UpdaterEvent): void {
  getMainWindow()?.webContents.send('updater:event', event);
}

function sanitizeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
