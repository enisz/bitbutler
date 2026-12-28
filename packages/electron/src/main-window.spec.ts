import { afterEach, describe, expect, it, vi } from 'vitest';

const mockApp = vi.hoisted(() => ({ isPackaged: false, getAppPath: () => '/app' }));
const mockShellOpenExternal = vi.hoisted(() => vi.fn());
const mockOnHeadersReceived = vi.hoisted(() => vi.fn());
const mockWindowOpenHandler = vi.hoisted(() => vi.fn());
const mockScreen = vi.hoisted(() => ({
  getDisplayMatching: vi.fn(() => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } })),
}));

const mockDebugger = vi.hoisted(() => ({
  attach: vi.fn(),
  sendCommand: vi.fn(() => Promise.resolve()),
}));

const mockWebContents = vi.hoisted(() => ({
  debugger: mockDebugger,
  on: vi.fn(),
  once: vi.fn(),
  send: vi.fn(),
  setWindowOpenHandler: mockWindowOpenHandler,
}));

// Vitest 4 invokes a mock's implementation through `Reflect.construct` when the mock is called with
// `new`, so the implementation has to be a `function` (arrow functions are not constructable).
const MockBrowserWindow = vi.hoisted(() =>
  vi.fn().mockImplementation(function () {
    return {
      webContents: mockWebContents,
      loadURL: vi.fn(),
      loadFile: vi.fn(),
      on: vi.fn(),
      isMaximized: vi.fn(() => false),
      isMinimized: vi.fn(() => false),
      isVisible: vi.fn(() => true),
      isFullScreen: vi.fn(() => false),
      isDestroyed: vi.fn(() => false),
      getSize: vi.fn(() => [600, 750]),
      getBounds: vi.fn(() => ({ x: 0, y: 0, width: 600, height: 750 })),
      getContentSize: vi.fn(() => [600, 700]),
      setContentSize: vi.fn(),
      setPosition: vi.fn(),
    };
  }),
);

vi.mock('electron', () => ({
  BrowserWindow: MockBrowserWindow,
  app: mockApp,
  screen: mockScreen,
  session: { defaultSession: { webRequest: { onHeadersReceived: mockOnHeadersReceived } } },
  shell: { openExternal: mockShellOpenExternal },
}));

vi.mock('node:fs', () => ({
  default: { existsSync: () => false },
  existsSync: () => false,
}));

describe('createMainWindow', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    mockApp.isPackaged = false;
  });

  describe('dev window mode (BB_WINDOW_MODE)', () => {
    const createdOptions = async () => {
      const { createMainWindow } = await import('./main-window.js');
      createMainWindow();
      return MockBrowserWindow.mock.calls[0][0];
    };

    it('getWindowMode returns desktop by default and keeps the desktop window', async () => {
      const { getWindowMode } = await import('./main-window.js');
      expect(getWindowMode()).toBe('desktop');
      expect(await createdOptions()).toMatchObject({ width: 600, height: 750, resizable: true });
    });

    it('returns phone for BB_WINDOW_MODE=phone in dev with a fixed phone window', async () => {
      vi.stubEnv('BB_WINDOW_MODE', 'phone');
      const { getWindowMode } = await import('./main-window.js');
      expect(getWindowMode()).toBe('phone');
      expect(await createdOptions()).toMatchObject({
        width: 412,
        height: 915,
        useContentSize: true,
        resizable: false,
      });
    });

    it('creates a resizable tablet window in tablet mode', async () => {
      vi.stubEnv('BB_WINDOW_MODE', 'tablet');
      expect(await createdOptions()).toMatchObject({
        width: 1180,
        height: 820,
        useContentSize: true,
        resizable: true,
      });
    });

    it('treats an unknown value as desktop', async () => {
      vi.stubEnv('BB_WINDOW_MODE', 'watch');
      const { getWindowMode } = await import('./main-window.js');
      expect(getWindowMode()).toBe('desktop');
    });

    it('shrinks a device window taller than the work area and moves it to its top', async () => {
      const { fitToWorkArea } = await import('./main-window.js');
      const window = {
        getBounds: () => ({ x: 100, y: 50, width: 412, height: 1200 }),
        getContentSize: () => [412, 1140],
        setContentSize: vi.fn(),
        setPosition: vi.fn(),
      };
      fitToWorkArea(window as never);
      expect(window.setContentSize).toHaveBeenCalledWith(412, 980);
      expect(window.setPosition).toHaveBeenCalledWith(100, 0);
    });

    it('leaves a window that fits the work area alone', async () => {
      const { fitToWorkArea } = await import('./main-window.js');
      const window = {
        getBounds: () => ({ x: 0, y: 0, width: 412, height: 1000 }),
        getContentSize: () => [412, 940],
        setContentSize: vi.fn(),
        setPosition: vi.fn(),
      };
      fitToWorkArea(window as never);
      expect(window.setContentSize).not.toHaveBeenCalled();
    });

    it.each(['phone', 'tablet'])('emulates a touch screen in %s mode', async (mode) => {
      vi.stubEnv('BB_WINDOW_MODE', mode);
      await createdOptions();
      expect(mockDebugger.attach).toHaveBeenCalledWith('1.3');
      expect(mockDebugger.sendCommand).toHaveBeenCalledWith('Emulation.setTouchEmulationEnabled', {
        enabled: true,
        maxTouchPoints: 5,
      });
      expect(mockDebugger.sendCommand).toHaveBeenCalledWith(
        'Emulation.setEmitTouchEventsForMouse',
        {
          enabled: true,
          configuration: 'mobile',
        },
      );
    });

    it('does not emulate touch in desktop mode', async () => {
      await createdOptions();
      expect(mockDebugger.attach).not.toHaveBeenCalled();
    });

    it('keeps going without touch emulation when the debugger cannot attach', async () => {
      vi.stubEnv('BB_WINDOW_MODE', 'phone');
      mockDebugger.attach.mockImplementationOnce(() => {
        throw new Error('already attached');
      });
      await expect(createdOptions()).resolves.toBeDefined();
      expect(mockDebugger.sendCommand).not.toHaveBeenCalled();
    });

    it('getWindowMode returns desktop when packaged', async () => {
      mockApp.isPackaged = true;
      vi.stubEnv('BB_WINDOW_MODE', 'phone');
      const { getWindowMode } = await import('./main-window.js');
      expect(getWindowMode()).toBe('desktop');
    });
  });

  it('opens links clicked with target=_blank in the OS default browser instead of a new Electron window', async () => {
    const { createMainWindow } = await import('./main-window.js');
    createMainWindow();

    expect(mockWindowOpenHandler).toHaveBeenCalledTimes(1);
    const handler = mockWindowOpenHandler.mock.calls[0][0];

    const result = handler({ url: 'https://github.com/enisz/bitbutler/pull/55' });

    expect(mockShellOpenExternal).toHaveBeenCalledWith(
      'https://github.com/enisz/bitbutler/pull/55',
    );
    expect(result).toEqual({ action: 'deny' });
  });

  it('denies non-http(s) schemes without invoking shell.openExternal', async () => {
    const { createMainWindow } = await import('./main-window.js');
    createMainWindow();

    const handler = mockWindowOpenHandler.mock.calls[0][0];
    const result = handler({ url: 'file:///etc/passwd' });

    expect(mockShellOpenExternal).not.toHaveBeenCalled();
    expect(result).toEqual({ action: 'deny' });
  });

  it('denies malformed URLs without throwing', async () => {
    const { createMainWindow } = await import('./main-window.js');
    createMainWindow();

    const handler = mockWindowOpenHandler.mock.calls[0][0];
    const result = handler({ url: 'not-a-url' });

    expect(mockShellOpenExternal).not.toHaveBeenCalled();
    expect(result).toEqual({ action: 'deny' });
  });
});
