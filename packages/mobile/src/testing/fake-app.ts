import type { AppPlugin } from '@capacitor/app';
import { vi } from 'vitest';

export function createFakeApp() {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const addListener = vi.fn(async (event: string, listener: (event: never) => void) => {
    listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    return { remove: async () => undefined };
  });
  return {
    exitApp: vi.fn(async () => undefined),
    minimizeApp: vi.fn(async () => undefined),
    addListener: addListener as unknown as AppPlugin['addListener'],
    fire(event: string, payload: unknown) {
      for (const listener of listeners.get(event) ?? []) listener(payload as never);
    },
  };
}
