import { setSuspended } from '@bitbutler/core/qb/poller.js';
import type { AppPlugin } from '@capacitor/app';

export interface AppEvents {
  onBack(handler: () => boolean): () => void;
}

/** The back button: the interface closes what is on top, and with nothing left the app steps back. */
export function createBackButton(app: Pick<AppPlugin, 'addListener' | 'minimizeApp'>): AppEvents {
  let current: (() => boolean) | undefined;

  function handled(): boolean {
    try {
      return current?.() ?? false;
    } catch (error) {
      console.error('[BitButler][mobile] The back button handler failed.', error);
      return true;
    }
  }

  app
    .addListener('backButton', () => {
      if (!handled()) void app.minimizeApp();
    })
    .catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not listen to the back button.', error);
    });

  return {
    onBack(handler) {
      current = handler;
      return () => {
        if (current === handler) current = undefined;
      };
    },
  };
}

/** No polling while the app is not on the screen; it catches up when it is opened again. */
export function restInBackground(app: Pick<AppPlugin, 'addListener'>): void {
  app
    .addListener('appStateChange', ({ isActive }) => setSuspended(!isActive))
    .catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not follow the state of the app.', error);
    });
}
