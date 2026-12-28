import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ipcHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>());
const ipcOnHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>());
const mockCheckForUpdate = vi.hoisted(() => vi.fn());
const mockShellOpenExternal = vi.hoisted(() => vi.fn());
const mockShellOpenPath = vi.hoisted(() => vi.fn(() => Promise.resolve('')));
const mockShellShowItemInFolder = vi.hoisted(() => vi.fn());
const mockDialogShowOpenDialog = vi.hoisted(() =>
  vi.fn(() => Promise.resolve({ filePaths: [] as string[] })),
);
const mockAppGetVersion = vi.hoisted(() => vi.fn(() => '1.0.0'));
const mockAppQuit = vi.hoisted(() => vi.fn());
const mockOpenLogsFolder = vi.hoisted(() => vi.fn());

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getVersion: mockAppGetVersion,
    quit: mockAppQuit,
  },
  shell: {
    openExternal: mockShellOpenExternal,
    openPath: mockShellOpenPath,
    showItemInFolder: mockShellShowItemInFolder,
  },
  dialog: {
    showOpenDialog: mockDialogShowOpenDialog,
  },
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, handler);
    }),
    on: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      ipcOnHandlers.set(channel, handler);
    }),
  },
}));

vi.mock('../logs-folder.js', () => ({
  openLogsFolder: mockOpenLogsFolder,
}));

vi.mock('@bitbutler/core/releases.js', () => ({ checkForUpdate: mockCheckForUpdate }));

describe('electron IPC handlers', () => {
  beforeEach(() => {
    vi.resetModules();
    ipcHandlers.clear();
    ipcOnHandlers.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  async function registerAndGetHandlers() {
    const { registerElectronIpcHandlers } = await import('./electron.js');
    registerElectronIpcHandlers();
    return ipcHandlers;
  }

  async function registerAndGetOnHandlers() {
    const { registerElectronIpcHandlers } = await import('./electron.js');
    registerElectronIpcHandlers();
    return ipcOnHandlers;
  }

  describe('electron:quit', () => {
    it('opens the logs folder on request', async () => {
      const { registerElectronIpcHandlers } = await import('./electron.js');
      registerElectronIpcHandlers();

      ipcOnHandlers.get('electron:open-logs-folder')!();

      expect(mockOpenLogsFolder).toHaveBeenCalledOnce();
    });

    it('calls app.quit()', async () => {
      const handlers = await registerAndGetOnHandlers();
      handlers.get('electron:quit')!(null);
      expect(mockAppQuit).toHaveBeenCalled();
    });
  });

  describe('electron:is-dev', () => {
    it('returns true when app is not packaged', async () => {
      const handlers = await registerAndGetHandlers();
      expect(await handlers.get('electron:is-dev')!(null)).toBe(true);
    });

    it('returns false when app is packaged', async () => {
      const electronMock = (await import('electron')) as any;
      electronMock.app.isPackaged = true;
      const handlers = await registerAndGetHandlers();
      expect(await handlers.get('electron:is-dev')!(null)).toBe(false);
      electronMock.app.isPackaged = false;
    });
  });

  describe('electron:get-platform', () => {
    it('returns the current process platform', async () => {
      const handlers = await registerAndGetHandlers();
      expect(await handlers.get('electron:get-platform')!(null)).toBe(process.platform);
    });
  });

  describe('electron:open-external-url', () => {
    it('calls shell.openExternal with the given URL', async () => {
      const handlers = await registerAndGetHandlers();
      await handlers.get('electron:open-external-url')!(null, 'https://example.com');
      expect(mockShellOpenExternal).toHaveBeenCalledWith('https://example.com');
    });
  });

  describe('electron:open-path', () => {
    it('calls shell.openPath with the given path', async () => {
      const handlers = await registerAndGetHandlers();
      await handlers.get('electron:open-path')!(null, '/some/file.txt');
      expect(mockShellOpenPath).toHaveBeenCalledWith('/some/file.txt');
    });
  });

  describe('electron:show-item-in-folder', () => {
    it('calls shell.showItemInFolder with the given path', async () => {
      const handlers = await registerAndGetHandlers();
      await handlers.get('electron:show-item-in-folder')!(null, '/some/file.txt');
      expect(mockShellShowItemInFolder).toHaveBeenCalledWith('/some/file.txt');
    });
  });

  describe('electron:show-open-dialog', () => {
    it('returns undefined when no folder is selected', async () => {
      mockDialogShowOpenDialog.mockResolvedValue({ filePaths: [] });
      const handlers = await registerAndGetHandlers();
      expect(await handlers.get('electron:show-open-dialog')!(null)).toBeUndefined();
    });

    it('returns the selected folder path', async () => {
      mockDialogShowOpenDialog.mockResolvedValue({ filePaths: ['/selected/folder'] });
      const handlers = await registerAndGetHandlers();
      expect(await handlers.get('electron:show-open-dialog')!(null)).toBe('/selected/folder');
    });

    it('passes defaultPath through to dialog.showOpenDialog when provided', async () => {
      mockDialogShowOpenDialog.mockResolvedValue({ filePaths: ['/selected/folder'] });
      const handlers = await registerAndGetHandlers();
      await handlers.get('electron:show-open-dialog')!(null, '/downloads');
      expect(mockDialogShowOpenDialog).toHaveBeenCalledWith({
        properties: ['openDirectory'],
        defaultPath: '/downloads',
      });
    });

    it('omits defaultPath from the dialog options when not provided', async () => {
      mockDialogShowOpenDialog.mockResolvedValue({ filePaths: [] });
      const handlers = await registerAndGetHandlers();
      await handlers.get('electron:show-open-dialog')!(null);
      expect(mockDialogShowOpenDialog).toHaveBeenCalledWith({ properties: ['openDirectory'] });
    });
  });

  it('electron:check-for-update looks for releases newer than this version', async () => {
    mockAppGetVersion.mockReturnValue('1.0.0');
    mockCheckForUpdate.mockResolvedValue({ updateAvailable: false, currentVersion: '1.0.0' });
    const handlers = await registerAndGetHandlers();
    expect(await handlers.get('electron:check-for-update')!(null)).toEqual({
      updateAvailable: false,
      currentVersion: '1.0.0',
    });
    expect(mockCheckForUpdate).toHaveBeenCalledExactlyOnceWith('1.0.0');
  });

  it('electron:get-app-platform returns mobile for phone and tablet', async () => {
    const handlers = await registerAndGetOnHandlers();
    const handler = handlers.get('electron:get-app-platform')!;

    for (const [mode, expected] of [
      ['phone', 'mobile'],
      ['tablet', 'mobile'],
      ['', 'desktop'],
    ]) {
      vi.stubEnv('BB_WINDOW_MODE', mode);
      const event: { returnValue?: string } = {};
      handler(event);
      expect(event.returnValue).toBe(expected);
    }
    vi.unstubAllEnvs();
  });
});
