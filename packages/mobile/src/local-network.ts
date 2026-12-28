import type { IpcResult } from '@bitbutler/shared';

/** Implemented in `LocalNetworkPlugin.java`. */
export interface LocalNetworkPlugin {
  /** Asks the user only if needed. Before Android 17 there is nothing to ask. */
  request(): Promise<{ granted: boolean }>;
}

type Login = (...args: unknown[]) => Promise<IpcResult<unknown>>;

const HINT =
  'The server does not answer. To reach one on the local network, BitButler needs the "Nearby devices" permission, in the settings of Android.';

/** Without the permission Android drops the requests to a home server, so ask before signing in. */
export function askForLocalNetwork(plugin: LocalNetworkPlugin, login: Login): Login {
  return async (...args) => {
    const { granted } = await plugin.request().catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not ask for the local network.', error);
      return { granted: true };
    });
    const result = await login(...args);
    if (granted || result.ok || result.code !== 'UNREACHABLE') return result;
    // Not UNREACHABLE: the interface retries that by itself, and the question would come each time.
    return { ok: false, code: 'FAILED', message: HINT };
  };
}
