import { vi } from 'vitest';
import type { OpenedItemsPlugin } from '../opened-items.js';

type Taken = Awaited<ReturnType<OpenedItemsPlugin['take']>>;

/** The smallest torrent there is: one file, `a.txt`. */
export const TORRENT_BYTES = new TextEncoder().encode(
  `d4:infod6:lengthi1e4:name5:a.txt12:piece lengthi16384e6:pieces20:${'x'.repeat(20)}ee`,
);

export function createFakeOpenedItems() {
  let waiting: Taken = { files: [], texts: [] };
  const listeners: (() => void)[] = [];
  return {
    take: vi.fn(async () => {
      const taken = waiting;
      waiting = { files: [], texts: [] };
      return taken;
    }),
    addListener: vi.fn(async (_event: 'opened', listener: () => void) => {
      listeners.push(listener);
    }),
    /** Another app opens or shares something. */
    open({ files = [], texts = [] }: Partial<Taken>) {
      waiting.files.push(...files);
      waiting.texts.push(...texts);
      for (const listener of listeners) listener();
    },
  } satisfies OpenedItemsPlugin & Record<string, unknown>;
}
