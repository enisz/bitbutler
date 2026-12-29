import type { MenuItemConstructorOptions } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockBuildFromTemplate = vi.hoisted(() =>
  vi.fn((template: MenuItemConstructorOptions[]) => template),
);
const trayIcons = vi.hoisted(() => [] as string[]);
const mockSetContextMenu = vi.hoisted(() => vi.fn());
const mockGetActiveServerId = vi.hoisted(() => vi.fn<() => string | null>(() => 'srv'));
const qb = vi.hoisted(() => ({
  start: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve()),
  speedLimitsMode: vi.fn(() => Promise.resolve(false)),
  toggleSpeedLimitsMode: vi.fn(() => Promise.resolve()),
}));
const limits = vi.hoisted(() => {
  class LimitChangedError extends Error {}
  return {
    LimitChangedError,
    known: null as { alternative: boolean; upload: number; download: number } | null,
    removed: null as number | null,
    listener: (): void => undefined,
    remove: vi.fn((_id: string, _kind: string) => Promise.resolve({ alternative: false })),
    restore: vi.fn(() => Promise.resolve()),
    refresh: vi.fn(() => Promise.resolve()),
  };
});
const mockNotify = vi.hoisted(() => vi.fn());
const osSettings = vi.hoisted(() => ({ enabled: true, onlyWhenMinimized: false, errors: true }));

vi.mock('electron', () => ({
  Menu: { buildFromTemplate: mockBuildFromTemplate },
  Tray: class {
    constructor(icon: string) {
      trayIcons.push(icon);
    }
    setToolTip = vi.fn();
    setContextMenu = mockSetContextMenu;
    on = vi.fn();
    destroy = vi.fn();
  },
  app: { isPackaged: false, getAppPath: () => '/app', quit: vi.fn() },
}));
vi.mock('./i18n.js', () => ({ t: (key: string) => key }));
vi.mock('@bitbutler/core/qb/session.js', () => ({
  getCookieJar: () => new Map([['srv', 'cookie']]),
}));
vi.mock('./ipc/server.js', () => ({
  getActiveServerId: mockGetActiveServerId,
  getServerName: () => 'Home',
}));
vi.mock('./ipc/settings.js', () => ({ getOsNotificationSettings: () => osSettings }));
vi.mock('./notification.js', () => ({ notify: mockNotify }));
vi.mock('@bitbutler/core/qb/torrents.js', () => ({ start: qb.start, stop: qb.stop }));
vi.mock('@bitbutler/core/qb/transfer.js', () => ({
  speedLimitsMode: qb.speedLimitsMode,
  toggleSpeedLimitsMode: qb.toggleSpeedLimitsMode,
}));
vi.mock('./qb/global-limits.js', () => ({
  LimitChangedError: limits.LimitChangedError,
  getGlobalLimits: () => limits.known,
  getRemovedLimit: () => limits.removed,
  onGlobalLimitsChange: (listener: () => void) => (limits.listener = listener),
  removeGlobalLimit: limits.remove,
  restoreGlobalLimit: limits.restore,
  refreshGlobalLimits: limits.refresh,
}));

describe('tray menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    mockGetActiveServerId.mockReturnValue('srv');
    limits.known = null;
    limits.removed = null;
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
    ['electron.tray.remove-upload-limit', () => limits.remove, ['srv', 'upload']],
    ['electron.tray.remove-download-limit', () => limits.remove, ['srv', 'download']],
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

  it('has the icon without the version, which could not be read in this size', async () => {
    await items();
    expect(trayIcons.at(-1)).toMatch(/bitbutler-small\.png$/);
  });

  describe('limit items', () => {
    const labels = (list: MenuItemConstructorOptions[]) => list.map((i) => i.label);

    it('offers to restore a removed limit, with its value', async () => {
      limits.known = { alternative: false, upload: 0, download: 100 };
      limits.removed = 5 * 1024 * 1024;
      const list = await items();
      const label = 'electron.tray.restore-upload-limit (5 MB/s)';
      expect(labels(list)).toContain(label);
      expect(labels(list)).toContain('electron.tray.remove-download-limit');

      await click(list, label);
      expect(limits.restore).toHaveBeenCalledWith('srv', 'upload', false);
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        'electron.tray.notification.upload-limit-restored',
        'Home',
      );
    });

    it('names the alternative limits while they are in use', async () => {
      limits.known = { alternative: true, upload: 100, download: 0 };
      limits.removed = 1536;
      limits.remove.mockResolvedValueOnce({ alternative: true });
      const list = await items();
      expect(labels(list)).toContain('electron.tray.restore-alt-download-limit (1.5 KB/s)');
      await click(list, 'electron.tray.remove-alt-upload-limit');
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        'electron.tray.notification.alt-upload-limit-removed',
        'Home',
      );
    });

    it('says so when the limit has changed on the server', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      limits.known = { alternative: false, upload: 0, download: 0 };
      limits.removed = 1024;
      limits.restore.mockRejectedValueOnce(new limits.LimitChangedError());
      await click(await items(), 'electron.tray.restore-upload-limit (1 KB/s)');
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        'electron.tray.notification.upload-limit-restore-failed',
        'Home\nelectron.tray.notification.limit-changed',
      );
      log.mockRestore();
    });

    it('rebuilds the menu when the limits change', async () => {
      await items();
      mockSetContextMenu.mockClear();
      limits.listener();
      expect(mockSetContextMenu).toHaveBeenCalledOnce();
    });

    it('still reports the alternative speed when reading the limits after it fails', async () => {
      limits.refresh.mockRejectedValueOnce(new Error('offline'));
      await click(await items(), 'electron.tray.toggle-alt-speed');
      expect(mockNotify).toHaveBeenCalledExactlyOnceWith(
        'electron.tray.notification.alt-speed-on',
        'Home',
      );
    });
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
      ['remove-upload-limit', () => limits.remove, 'upload-limit-failed'],
      ['remove-download-limit', () => limits.remove, 'download-limit-failed'],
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
