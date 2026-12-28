import { createMobileBridge } from '@bitbutler/mobile';

/** Replaces `install-bridge.ts` in the `mobile` build. */
export async function installBridge(): Promise<void> {
  window.bitbutler = await createMobileBridge();
}
