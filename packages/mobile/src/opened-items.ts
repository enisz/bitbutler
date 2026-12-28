import { parseTorrentBufferToDraft } from '@bitbutler/core/torrents/parse-torrent.js';
import type { BitButlerAPI, TorrentDraft } from '@bitbutler/shared';
import { fromBase64 } from './base64.js';
import { createEventHub } from './event-hub.js';

/** Our own Android plugin. It keeps what other apps open or share until it is taken. */
export interface OpenedItemsPlugin {
  take(): Promise<{ files: { name: string; data?: string; error?: string }[]; texts: string[] }>;
  addListener(event: 'opened', listener: () => void): Promise<unknown>;
}

export interface OpenedItems {
  window: Pick<BitButlerAPI['window'], 'setOpenFilesEnabled' | 'onTorrentDrafts' | 'onOpenLinks'>;
  /** The content of an opened file, by the path its draft carries. */
  read(path: string): Uint8Array | undefined;
  /** False when there is no such file. */
  forget(path: string): boolean;
}

/** The magnet links and web addresses in a shared text, each one once. */
export function linksIn(text: string): string[] {
  const links = text.match(/(?:magnet:\?|https?:\/\/)[^\s<>"]+/gi) ?? [];
  // The full stop or bracket after an address belongs to the sentence around it.
  return [...new Set(links.map((l) => (/^http/i.test(l) ? l.replace(/[.,;)]+$/, '') : l)))];
}

/** Hands opened files and links to the interface, but only while someone is signed in. */
export function createOpenedItems(plugin: OpenedItemsPlugin): OpenedItems {
  const contents = new Map<string, Uint8Array>();
  const drafts = createEventHub<TorrentDraft[]>('torrentDrafts');
  const links = createEventHub<string[]>('openLinks');
  let enabled = false;

  async function toDraft(file: { name: string; data?: string; error?: string }) {
    const path = `opened/${crypto.randomUUID()}/${file.name}`;
    const meta = { source: 'renderer' as const, originalPath: path, originalName: file.name };
    if (file.data === undefined) {
      const error = { message: file.error ?? 'The file could not be read.', code: 'READ_FAILED' };
      return { ...meta, receivedAt: Date.now(), error };
    }
    const data = fromBase64(file.data);
    const draft = await parseTorrentBufferToDraft(data, meta);
    if (!draft.error) contents.set(path, data);
    return draft;
  }

  async function takeAll(): Promise<void> {
    try {
      const { files, texts } = await plugin.take();
      const found = texts.map(linksIn);
      const received: TorrentDraft[] = await Promise.all(files.map(toDraft));
      if (found.some((list) => list.length === 0)) {
        const error = { message: 'The shared text has no link.', code: 'NO_LINK' };
        received.push({ source: 'renderer', receivedAt: Date.now(), error });
      }
      if (received.length > 0) drafts.emit(received);
      if (found.flat().length > 0) links.emit(found.flat());
    } catch (error) {
      console.error('[BitButler][mobile] Could not take the opened items.', error);
    }
  }

  plugin
    .addListener('opened', () => {
      if (enabled) void takeAll();
    })
    .catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not listen for opened items.', error);
    });

  return {
    window: {
      async setOpenFilesEnabled(value) {
        enabled = value;
        // Not awaited: a file from the cloud may take a while, and signing in waits for this call.
        if (enabled) void takeAll();
        return { enabled };
      },
      onTorrentDrafts: drafts.subscribe,
      onOpenLinks: links.subscribe,
    },
    read: (path) => contents.get(path),
    forget: (path) => contents.delete(path),
  };
}
