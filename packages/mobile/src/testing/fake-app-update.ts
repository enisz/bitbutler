import { vi } from 'vitest';
import type { AppUpdatePlugin } from '../updater.js';

export function createFakeAppUpdate() {
  const listeners = new Map<string, (event?: unknown) => void>();
  return {
    install: vi.fn<AppUpdatePlugin['install']>(async () => undefined),
    cancel: vi.fn(async () => undefined),
    addListener: vi.fn(async (event: string, listener: (event: never) => void) => {
      listeners.set(event, listener as (event?: unknown) => void);
    }),
    fire(event: 'progress' | 'downloaded', payload?: unknown) {
      listeners.get(event)?.(payload);
    },
  } satisfies AppUpdatePlugin & Record<string, unknown>;
}
