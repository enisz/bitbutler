import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import type { BitButlerAPI } from '@bitbutler/shared';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { CapacitorHttp, SystemBars, registerPlugin } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { buildBridge } from './bridge.js';
import { pickFile } from './file-picker.js';
import type { LocalNetworkPlugin } from './local-network.js';
import type { OpenedItemsPlugin } from './opened-items.js';
import { followTheme } from './system-bars.js';
import type { SystemInfoPlugin } from './system-info.js';
import type { AppUpdatePlugin } from './updater.js';

/** The `window.bitbutler` of the Android app. Has to be installed before the interface starts. */
export function createMobileBridge(): Promise<BitButlerAPI> {
  followTheme(document.documentElement, SystemBars);
  return buildBridge({
    http: CapacitorHttp,
    preferences: Preferences,
    passwords: SecureStorage,
    files: Filesystem,
    share: Share,
    browser: Browser,
    app: App,
    opened: registerPlugin<OpenedItemsPlugin>('OpenedItems'),
    localNetwork: registerPlugin<LocalNetworkPlugin>('LocalNetwork'),
    update: registerPlugin<AppUpdatePlugin>('AppUpdate'),
    system: registerPlugin<SystemInfoPlugin>('SystemInfo'),
    pickFile: () => pickFile(document),
  });
}
