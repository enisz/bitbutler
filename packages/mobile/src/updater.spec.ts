import { setCorePlatform } from '@bitbutler/core/platform.js';
import type { UpdaterEvent } from '@bitbutler/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeAppUpdate } from './testing/fake-app-update.js';
import { createUpdater } from './updater.js';

const INFO = { sdk: 37, version: '2.0.6', developer: false };
const APK = {
  name: 'bitbutler-2.0.7.apk',
  size: 1000,
  digest: 'sha256:abc',
  browser_download_url: 'https://github.test/bitbutler-2.0.7.apk',
};
const DEB = { ...APK, name: 'bitbutler-2.0.7.deb' };

function setup(info: typeof INFO | null = INFO, assets: object[] = [DEB, APK]) {
  const release = { tag_name: 'v2.0.7', published_at: '2026-12-01T00:00:00Z', assets };
  const sendHttp = vi.fn(async () => ({ status: 200, body: JSON.stringify([release]) }));
  setCorePlatform({ sendHttp } as never);
  const plugin = createFakeAppUpdate();
  const updater = createUpdater(plugin, info);
  const events: UpdaterEvent[] = [];
  updater.api.onEvent((event) => events.push(event));
  return { plugin, updater, events, sendHttp };
}

describe('createUpdater', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('finds a newer release', async () => {
    const { updater } = setup();
    expect(await updater.checkForUpdate()).toMatchObject({
      updateAvailable: true,
      currentVersion: '2.0.6',
    });
    expect(await updater.api.getCapability()).toEqual({ mode: 'self', installKind: 'apk' });
  });

  it('installs the APK of the release and reports how it goes', async () => {
    const { plugin, updater, events } = setup();
    plugin.install.mockImplementation(async () => {
      plugin.fire('progress', { transferred: 250, total: 1000 });
      plugin.fire('downloaded');
    });
    await updater.api.updateNow();
    expect(plugin.install).toHaveBeenCalledExactlyOnceWith({
      url: APK.browser_download_url,
      size: 1000,
      sha256: 'abc',
    });
    await vi.waitFor(() =>
      expect(events).toEqual([
        { status: 'checking' },
        { status: 'downloading', percent: 25, transferred: 250, total: 1000 },
        { status: 'downloaded' },
      ]),
    );
  });

  it('goes back to the offer when the user stops it', async () => {
    const { plugin, updater, events } = setup();
    plugin.install.mockRejectedValue(Object.assign(new Error('Cancelled.'), { code: 'CANCELLED' }));
    await updater.api.updateNow();
    await vi.waitFor(() => expect(events.at(-1)).toEqual({ status: 'idle' }));
    await updater.api.cancelDownload();
    expect(plugin.cancel).toHaveBeenCalledOnce();
  });

  it('reports a failed installation, a release without an APK and a failed check', async () => {
    const { plugin, updater, events } = setup();
    plugin.install.mockRejectedValue(new Error('The downloaded file is damaged.'));
    await updater.api.updateNow();
    await vi.waitFor(() =>
      expect(events.at(-1)).toEqual({
        status: 'error',
        message: 'The downloaded file is damaged.',
      }),
    );

    const other = setup(INFO, [DEB]);
    await other.updater.api.updateNow();
    await vi.waitFor(() =>
      expect(other.events.at(-1)).toEqual({
        status: 'error',
        message: 'The latest release has no APK.',
      }),
    );

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    other.sendHttp.mockRejectedValue(new TypeError('offline'));
    await other.updater.api.updateNow();
    await vi.waitFor(() =>
      expect(other.events.at(-1)).toEqual({ status: 'error', message: 'offline' }),
    );
    expect(other.plugin.install).not.toHaveBeenCalled();
  });

  it('leaves a developer build, and one that does not know itself, alone', async () => {
    const developer = setup({ ...INFO, developer: true }).updater;
    expect(await developer.api.getCapability()).toEqual({
      mode: 'none',
      installKind: 'development',
    });
    const unknown = setup(null).updater;
    expect(await unknown.api.getCapability()).toEqual({ mode: 'none', installKind: 'unknown' });
    expect((await unknown.checkForUpdate()).error).toBe('The version of the app is unknown.');
  });
});
