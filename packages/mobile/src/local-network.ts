import type { BitButlerAPI, LocalNetworkState } from '@bitbutler/shared';

/** Implemented in `LocalNetworkPlugin.java`. */
export interface LocalNetworkPlugin {
  getState(): Promise<{ state: LocalNetworkState }>;
  request(): Promise<{ state: LocalNetworkState }>;
  openSettings(): Promise<void>;
}

/** A failure counts as granted, so that it never stands in the way of signing in. */
export function createLocalNetwork(plugin: LocalNetworkPlugin): BitButlerAPI['localNetwork'] {
  const read = (answer: Promise<{ state: LocalNetworkState }>): Promise<LocalNetworkState> =>
    answer.then(
      ({ state }) => state,
      (error: unknown) => {
        console.error('[BitButler][mobile] The local network permission is unknown.', error);
        return 'granted';
      },
    );
  return {
    getState: () => read(plugin.getState()),
    request: () => read(plugin.request()),
    openSettings: () => plugin.openSettings(),
  };
}
