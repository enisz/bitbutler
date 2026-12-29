export interface SystemInfo {
  /** The API level of Android. */
  sdk: number;
  /** The version of BitButler. */
  version: string;
  developer: boolean;
}

/** Implemented in `SystemInfoPlugin.java`. */
export interface SystemInfoPlugin {
  getInfo(): Promise<SystemInfo>;
}

const ANDROID_13 = 33;

/** `null` when it cannot be read, which must not keep the app from starting. */
export async function readSystemInfo(plugin: SystemInfoPlugin): Promise<SystemInfo | null> {
  try {
    return await plugin.getInfo();
  } catch (error) {
    console.error('[BitButler][mobile] Could not read the system information.', error);
    return null;
  }
}

/** Since Android 13 the system itself shows that something was copied. */
export function confirmsCopy(info: SystemInfo | null): boolean {
  return !!info && info.sdk >= ANDROID_13;
}
