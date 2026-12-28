/** Implemented in `SystemInfoPlugin.java`. */
export interface SystemInfoPlugin {
  /** The API level of Android. */
  getInfo(): Promise<{ sdk: number }>;
}

const ANDROID_13 = 33;

/** Since Android 13 the system itself shows that something was copied. */
export async function confirmsCopy(plugin: SystemInfoPlugin): Promise<boolean> {
  try {
    return (await plugin.getInfo()).sdk >= ANDROID_13;
  } catch (error) {
    console.error('[BitButler][mobile] Could not read the version of Android.', error);
    return false;
  }
}
