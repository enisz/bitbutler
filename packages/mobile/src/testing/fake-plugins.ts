import { vi } from 'vitest';
import type { MobilePlugins } from '../bridge.js';
import type { PickedFile } from '../file-picker.js';
import { createFakeAppUpdate } from './fake-app-update.js';
import { createFakeApp } from './fake-app.js';
import { createFakeFiles, createFakeShareSheet } from './fake-files.js';
import { createFakeOpenedItems } from './fake-opened-items.js';
import { createFakePasswords, createFakePreferences } from './fake-storage.js';
import { type ServerReply, createNativeHttp } from './native-http.js';

export function createFakePlugins(handler: Parameters<typeof createNativeHttp>[0] = notFound) {
  return {
    http: createNativeHttp(handler),
    preferences: createFakePreferences(),
    passwords: createFakePasswords(),
    files: createFakeFiles(),
    share: createFakeShareSheet(),
    browser: { open: vi.fn(async () => undefined) },
    app: createFakeApp(),
    opened: createFakeOpenedItems(),
    localNetwork: {
      getState: vi.fn(async () => ({ state: 'granted' as const })),
      request: vi.fn(async () => ({ state: 'granted' as const })),
      openSettings: vi.fn(async () => undefined),
    },
    system: { getInfo: vi.fn(async () => ({ sdk: 37, version: '2.0.6', developer: false })) },
    update: createFakeAppUpdate(),
    pickFile: vi.fn(async (): Promise<PickedFile | undefined> => undefined),
  } satisfies MobilePlugins;
}

function notFound(): ServerReply {
  return { status: 404, body: 'Not Found' };
}
