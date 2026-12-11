import { BrowserWindow, app, session, shell } from 'electron';
import fs from 'node:fs';
import { join } from 'node:path';

const isDev = !app.isPackaged;

export type WindowMode = 'phone' | 'tablet' | 'desktop';

// Fixed content sizes for the dev-only phone and tablet modes (small enough for a laptop screen).
const FIXED_WINDOW_SIZES = {
  phone: { width: 390, height: 640 },
  tablet: { width: 900, height: 640 },
} as const;

/**
 * Dev helper: `npm run start:phone` / `start:tablet` set BB_WINDOW_MODE so the app opens in a
 * fixed window that triggers the matching responsive layout. Anything else - and every packaged
 * build - is the normal desktop window.
 */
export function getWindowMode(): WindowMode {
  if (app.isPackaged) return 'desktop';
  const mode = process.env['BB_WINDOW_MODE'];
  return mode === 'phone' || mode === 'tablet' ? mode : 'desktop';
}

function firstExistingPath(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

let cspApplied = false;

function applyContentSecurityPolicy(): void {
  if (cspApplied) return;
  cspApplied = true;

  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

export function createMainWindow(): BrowserWindow {
  applyContentSecurityPolicy();

  const appPath = app.getAppPath();
  const windowMode = getWindowMode();

  const iconCandidates = [
    join(appPath, 'dist', 'bitbutler', 'browser', 'bitbutler.png'),
    join(appPath, 'dist', 'bitbutler', 'bitbutler.png'),
  ];
  const windowIcon = firstExistingPath(iconCandidates);

  const mainWindow = new BrowserWindow({
    ...(windowMode !== 'desktop'
      ? {
          ...FIXED_WINDOW_SIZES[windowMode],
          useContentSize: true,
          resizable: false,
          fullscreenable: false,
          maximizable: false,
        }
      : {
          width: 768,
          height: 750,
          minWidth: 768,
          useContentSize: true,
          resizable: true,
          fullscreenable: true,
          maximizable: true,
        }),
    backgroundColor: '#121213',
    show: false,
    ...(windowIcon ? { icon: windowIcon } : {}),
    webPreferences: {
      contextIsolation: true,
      preload: join(appPath, 'packages', 'electron', 'dist', 'preload.js'),
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:4200');
  } else {
    const indexCandidates = [
      join(appPath, 'dist', 'bitbutler', 'browser', 'index.html'),
      join(appPath, 'dist', 'bitbutler', 'index.html'),
    ];
    const indexPath = firstExistingPath(indexCandidates);

    if (!indexPath) {
      console.error('Could not find Angular index.html in packaged app.', { indexCandidates });
    } else {
      mainWindow.loadFile(indexPath);
    }
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const { protocol } = new URL(url);
      if (protocol === 'https:' || protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Malformed URL - ignore.
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('did-fail-load', { code, desc, url });
  });

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('render-process-gone', details);
  });

  let lastState: object | null = null;
  const sendWindowState = (): void => {
    if (mainWindow.isDestroyed()) return;
    const [width, height] = mainWindow.getSize();
    const newState = {
      isMaximized: mainWindow.isMaximized(),
      isMinimized: mainWindow.isMinimized() || !mainWindow.isVisible(),
      isFullScreen: mainWindow.isFullScreen(),
      width,
      height,
    };

    if (lastState && JSON.stringify(newState) === JSON.stringify(lastState)) {
      return;
    }
    lastState = newState;

    mainWindow.webContents.send('window:state-change', newState);
  };

  let resizeTimeout: ReturnType<typeof setTimeout>;
  mainWindow.on('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(sendWindowState, 100);
  });

  mainWindow.on('maximize', sendWindowState);
  mainWindow.on('unmaximize', sendWindowState);
  mainWindow.on('enter-full-screen', sendWindowState);
  mainWindow.on('leave-full-screen', sendWindowState);

  mainWindow.on('hide', () => {
    mainWindow.webContents.send('window-visibility-change', 'hidden');
    sendWindowState();
  });

  mainWindow.on('show', () => {
    mainWindow.webContents.send('window-visibility-change', 'visible');
    sendWindowState();
  });

  mainWindow.webContents.once('did-finish-load', sendWindowState);

  return mainWindow;
}
