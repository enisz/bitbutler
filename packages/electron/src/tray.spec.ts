import type { MenuItemConstructorOptions } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockBuildFromTemplate = vi.hoisted(() =>
  vi.fn((template: MenuItemConstructorOptions[]) => template),
);
const mockSetContextMenu = vi.hoisted(() => vi.fn());
const mockGetActiveServerId = vi.hoisted(() => vi.fn<() => string | null>(() => 'srv'));
const qb = vi.hoisted(() => ({
  start: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve()),
  setUploadLimit: vi.fn(() => Promise.resolve()),
  setDownloadLimit: vi.fn(() => Promise.resolve()),
  speedLimitsMode: vi.fn(() => Promise.resolve(false)),
  toggleSpeedLimitsMode: vi.fn(() => Promise.resolve()),
}));
const mockNotify = vi.hoisted(() => vi.fn());
const osSettings = vi.hoisted(() => ({ enabled: true, onlyWhenMinimized: false, errors: true }));

vi.mock('electron', () => ({
  Menu: { buildFromTemplate: mockBuildFromTemplate },
  Tray: class {
    setToolTip = vi.fn();
    setContextMenu = mockSetContextMenu;
    on = vi.fn();
    destroy = vi.fn();
  },
  app: { isPackaged: false, getAppPath: () => '/app', quit: vi.fn() },
}));
vi.mock('./i18n.js', () => ({ t: (key: string) => key }));
vi.mock('./ipc/qbittorrent.js', () => ({ getCookieJar: () => new Map([['srv', 'cookie']]) }));
vi.mock('./ipc/server.js', () => ({
  getActiveServerId: mockGetActiveServerId,
  getServerName: () => 'Home',
}));
vi.mock('./ipc/settings.js', () => ({ getOsNotificationSettings: () => osSettings }));
vi.mock('./notification.js', () => ({ notify: mockNotify }));
vi.mock('./qb/torrents.js', () => ({ start: qb.start, stop: qb.stop }));
vi.mock('./qb/transfer.js', () => ({
  setUploadLimit: qb.setUploadLimit,
  setDownloadLimit: qb.setDownloadLimit,
  speedLimitsMode: qb.speedLimitsMode,
  toggleSpeedLimitsMode: qb.toggleSpeedLimitsMode,
}));

describe('tray menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    mockGetActiveServerId.mockReturnValue('srv');
    Object.assign(osSettings, { enabled: true, onlyWhenMinimized: false, errors: true });
  });

  async function items(
    win = { isDestroyed: () => false, isVisible: () => false, isMinimized: () => false },
  ): Promise<MenuItemConstructorOptions[]> {
    const { createTray } = await import('./tray.js');
    createTray(win as unknown as Electron.BrowserWindow);
    return mockBuildFromTemplate.mock.calls.at(-1)![0];
  }

  const click = (list: MenuItemConstructorOptions[], label: string): unknown =>
    (list.find((i) => i.label === label)!.click as () => unknown)();

  it.each([
    ['electron.tray.start-all-torrents', () => qb.start, ['srv', 'all']],
    ['electron.tray.stop-all-torrents', () => qb.stop, ['srv', 'all']],
    ['electron.tray.remove-upload-limit', () => qb.setUploadLimit, ['srv', 0]],
    ['electron.tray.remove-download-limit', () => qb.setDownloadLimit, ['srv', 0]],
    ['electron.tray.toggle-alt-speed', () => qb.toggleSpeedLimitsMode, ['srv']],
  ])('%s calls the matching domain function', async (label, fn, args) => {
    const list = await items();
    await click(list, label);
    expect(fn()).toHaveBeenCalledWith(...args);
  });

  it('does nothing without an active server', async () => {
    mockGetActiveServerId.mockReturnValue(null);
    const list = await items();
    await click(list, 'electron.tray.toggle-alt-speed');
    expect(qb.toggleSpeedLimitsMode).not.toHaveBeenCalled();
  });

  describe('notifications', () => {
    const windowState = (visible: boolean, minimized: boolean) => ({
      isDestroyed: () => false,
      isVisible: () => visible,
      isMinimized: () => minimized,
    });

    it.each([
      ['start-all-torrents', 'torrents-started'],
      ['stop-all-torrents', 'torrents-stopped'],
      ['remove-upload-limit', 'upload-limit-removed'],
      ['remove-download-limit', 'download-limit-removed'],
    ])('%s reports the outcome with the server name', async (item, title) => {
      await click(await items(), `electron.tray.${item}`);
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        `electron.tray.notification.${title}`,
        'Home',
      );
    });

    it.each([
      [false, 'alt-speed-on'],
      [true, 'alt-speed-off'],
    ])('says what alternative speed was switched to (was on: %s)', async (wasOn, title) => {
      qb.speedLimitsMode.mockResolvedValueOnce(wasOn);
      await click(await items(), 'electron.tray.toggle-alt-speed');
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        `electron.tray.notification.${title}`,
        'Home',
      );
    });

    it('waits for the server before it reports', async () => {
      let accept!: () => void;
      qb.start.mockReturnValueOnce(new Promise<void>((resolve) => (accept = resolve)));
      const done = click(await items(), 'electron.tray.start-all-torrents');
      expect(mockNotify).not.toHaveBeenCalled();
      accept();
      await done;
      expect(mockNotify).toHaveBeenCalledOnce();
    });

    it.each([
      ['start-all-torrents', () => qb.start, 'start-failed'],
      ['stop-all-torrents', () => qb.stop, 'stop-failed'],
      ['remove-upload-limit', () => qb.setUploadLimit, 'upload-limit-failed'],
      ['remove-download-limit', () => qb.setDownloadLimit, 'download-limit-failed'],
      ['toggle-alt-speed', () => qb.toggleSpeedLimitsMode, 'alt-speed-failed'],
    ])('%s reports a failure with its reason', async (item, fn, title) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      fn().mockRejectedValueOnce(new Error('fetch failed'));
      await click(await items(), `electron.tray.${item}`);
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        `electron.tray.notification.${title}`,
        'Home\nfetch failed',
      );
      expect(log).toHaveBeenCalled();
      log.mockRestore();
    });

    it('stays quiet when OS notifications are off, but still runs the action', async () => {
      osSettings.enabled = false;
      await click(await items(), 'electron.tray.start-all-torrents');
      expect(qb.start).toHaveBeenCalled();
      expect(mockNotify).not.toHaveBeenCalled();
    });

    it('leaves out only the failures when errors are off', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      osSettings.errors = false;
      const list = await items();
      qb.start.mockRejectedValueOnce(new Error('fetch failed'));
      await click(list, 'electron.tray.start-all-torrents');
      expect(mockNotify).not.toHaveBeenCalled();
      await click(list, 'electron.tray.stop-all-torrents');
      expect(mockNotify).toHaveBeenCalledOnce();
      log.mockRestore();
    });

    it.each([
      ['visible', true, false, 0],
      ['minimized', true, true, 1],
      ['hidden to the tray', false, false, 1],
    ])('only when minimized: window %s', async (_state, visible, minimized, calls) => {
      osSettings.onlyWhenMinimized = true;
      const list = await items(windowState(visible, minimized));
      await click(list, 'electron.tray.start-all-torrents');
      expect(mockNotify).toHaveBeenCalledTimes(calls);
    });
  });
});
