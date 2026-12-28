import { BrowserWindow, app, screen, session, shell } from 'electron';
import fs from 'node:fs';
import { join } from 'node:path';

const isDev = !app.isPackaged;

export type WindowMode = 'phone' | 'tablet' | 'desktop';

/**
 * Dev helper: `npm run start:phone` / `start:tablet` set BB_WINDOW_MODE so the app runs as the
 * mobile platform in a device-sized window with a touch screen. Packaged builds are always the
 * desktop window.
 */
export function getWindowMode(): WindowMode {
  if (app.isPackaged) return 'desktop';
  const mode = process.env['BB_WINDOW_MODE'];
  return mode === 'phone' || mode === 'tablet' ? mode : 'desktop';
}

const WINDOW_OPTIONS = {
  desktop: {
    width: 600,
    height: 750,
    resizable: true,
    fullscreenable: true,
    maximizable: true,
  },
  phone: {
    width: 412,
    height: 915,
    useContentSize: true,
    resizable: false,
    fullscreenable: false,
    maximizable: false,
  },
  // Resizable so it can be dragged to a portrait shape.
  tablet: {
    width: 1180,
    height: 820,
    useContentSize: true,
    resizable: true,
    fullscreenable: false,
    maximizable: false,
  },
} as const;

/**
 * Shrinks a device-sized dev window that is taller than the screen's work area (a laptop with
 * display scaling), so its bottom is not hidden under the taskbar. Keeps the width.
 */
export function fitToWorkArea(window: BrowserWindow): void {
  const area = screen.getDisplayMatching(window.getBounds()).workArea;
  const bounds = window.getBounds();
  const overflow = bounds.height - area.height;
  if (overflow <= 0) return;
  const [width, height] = window.getContentSize();
  window.setContentSize(width, height - overflow);
  window.setPosition(bounds.x, area.y);
}

function firstExistingPath(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Dev helper for the phone and tablet modes: makes the window a touch screen, as Chrome DevTools'
 * device mode does, so the mouse acts as a finger (a click is a tap, holding it a long press) and
 * the app shows its touch UI. Runs before the page loads, since the app reads the pointer type at
 * startup.
 */
function emulateTouch(window: BrowserWindow): void {
  const { debugger: cdp } = window.webContents;
  try {
    cdp.attach('1.3');
  } catch (error) {
    console.warn('Touch emulation is off: could not attach the debugger.', error);
    return;
  }
  void cdp.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  void cdp.sendCommand('Emulation.setEmitTouchEventsForMouse', {
    enabled: true,
    configuration: 'mobile',
  });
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

  const iconCandidates = [
    join(appPath, 'dist', 'bitbutler', 'browser', 'bitbutler.png'),
    join(appPath, 'dist', 'bitbutler', 'bitbutler.png'),
  ];
  const windowIcon = firstExistingPath(iconCandidates);

  const mainWindow = new BrowserWindow({
    ...WINDOW_OPTIONS[getWindowMode()],
    backgroundColor: '#121213',
    show: false,
    ...(windowIcon ? { icon: windowIcon } : {}),
    webPreferences: {
      contextIsolation: true,
      preload: join(appPath, 'packages', 'electron', 'dist', 'preload.js'),
    },
  });

  if (getWindowMode() !== 'desktop') {
    fitToWorkArea(mainWindow);
    emulateTouch(mainWindow);
  }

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
