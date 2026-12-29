import { checkForUpdate } from '@bitbutler/core/releases.js';
import type {
  BitButlerAPI,
  ReleaseAsset,
  UpdateCheckResponse,
  UpdaterEvent,
} from '@bitbutler/shared';
import { createEventHub } from './event-hub.js';
import type { SystemInfo } from './system-info.js';

/** Implemented in `AppUpdatePlugin.java`. */
export interface AppUpdatePlugin {
  /** Rejects with the code `CANCELLED` when the user stops it or refuses the installation. */
  install(options: { url: string; size: number; sha256?: string }): Promise<void>;
  cancel(): Promise<void>;
  addListener(
    event: 'progress',
    listener: (progress: { transferred: number; total: number }) => void,
  ): Promise<unknown>;
  addListener(event: 'downloaded', listener: () => void): Promise<unknown>;
}

export interface MobileUpdater {
  checkForUpdate: BitButlerAPI['electron']['checkForUpdate'];
  api: BitButlerAPI['updater'];
}

export function createUpdater(plugin: AppUpdatePlugin, info: SystemInfo | null): MobileUpdater {
  const events = createEventHub<UpdaterEvent>('updater');
  // A developer build is an app of its own, and the APK of a release would not update it.
  const canUpdate = !!info && !info.developer;

  const listening = Promise.all([
    plugin.addListener('progress', ({ transferred, total }) => {
      events.emit({
        status: 'downloading',
        percent: (transferred / total) * 100,
        transferred,
        total,
      });
    }),
    plugin.addListener('downloaded', () => events.emit({ status: 'downloaded' })),
  ]);
  listening.catch((error: unknown) => {
    console.error('[BitButler][mobile] Could not listen for the update.', error);
  });

  const check = async (): Promise<UpdateCheckResponse> =>
    info
      ? checkForUpdate(info.version)
      : { updateAvailable: false, error: 'The version of the app is unknown.' };

  async function updateNow(): Promise<void> {
    events.emit({ status: 'checking' });
    try {
      const { releases, error } = await check();
      if (error) throw new Error(String(error));
      const apk = releases?.[0]?.assets.find(isApk);
      if (!apk) throw new Error('The latest release has no APK.');
      await plugin.install({
        url: apk.browser_download_url,
        size: apk.size,
        sha256: /^sha256:(.+)$/.exec(apk.digest ?? '')?.[1],
      });
    } catch (error) {
      const { code, message } = error as { code?: string; message: string };
      events.emit(code === 'CANCELLED' ? { status: 'idle' } : { status: 'error', message });
    }
  }

  return {
    checkForUpdate: check,
    api: {
      getCapability: async () =>
        canUpdate
          ? { mode: 'self', installKind: 'apk' }
          : { mode: 'none', installKind: info?.developer ? 'development' : 'unknown' },
      updateNow,
      cancelDownload: () => plugin.cancel(),
      onEvent: events.subscribe,
    },
  };
}

function isApk(asset: ReleaseAsset): boolean {
  return asset.name.toLowerCase().endsWith('.apk');
}
