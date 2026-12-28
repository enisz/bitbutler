import { exportTorrentFile } from '@bitbutler/core/qb/torrent-details.js';
import { describeExportError, torrentFileName } from '@bitbutler/core/torrents/export-files.js';
import { parseTorrentBufferToDraft } from '@bitbutler/core/torrents/parse-torrent.js';
import type { BitButlerAPI, ExportTorrentFilesResult } from '@bitbutler/shared';
import type { ShareFiles } from './shared-files.js';

export const UNAVAILABLE = 'Not available on this platform.';

export function createTorrentFiles(
  shareFiles: ShareFiles,
  forgetOpened: (path: string) => boolean,
): {
  torrent: BitButlerAPI['torrent'];
  saveTorrentFiles: BitButlerAPI['export']['saveTorrentFiles'];
} {
  return {
    torrent: {
      async parse(payload) {
        const source = payload.source ?? 'manual';
        const originalName = payload.originalName ?? 'upload.torrent';
        const failed = (message: string, code: string) => ({
          source,
          receivedAt: Date.now(),
          error: { message, code },
        });

        if (payload.path) return failed(UNAVAILABLE, 'READ_FAILED');
        if (!payload.bytes?.length) {
          return failed('Invalid payload: expected {bytes}', 'INVALID_PAYLOAD');
        }
        return parseTorrentBufferToDraft(Uint8Array.from(payload.bytes), {
          source,
          originalPath: null,
          originalName,
        });
      },
      // Only our copy of an opened file: the original belongs to the app it came from.
      deleteFile: async ({ path }) =>
        forgetOpened(path) ? { ok: true } : { ok: false, error: UNAVAILABLE },
      scanFolder: async () => [],
    },

    async saveTorrentFiles({ serverId, items }) {
      const used = new Set<string>();
      const files: { name: string; data: Uint8Array }[] = [];
      const failed: ExportTorrentFilesResult['failed'] = [];

      for (const { hash, name } of items) {
        const filename = torrentFileName({ hash, name: shorten(name) }, used);
        try {
          files.push({ name: filename, data: await exportTorrentFile(serverId, hash) });
        } catch (err) {
          failed.push({ hash, name, error: describeExportError(err) });
        }
      }

      const shared = files.length > 0 && (await shareFiles(files));
      // Failures count even when the sheet was closed: the user has to hear about them.
      if (!shared && failed.length === 0) return { cancelled: true, savedPaths: [], failed };
      return { cancelled: false, savedPaths: shared ? files.map((f) => f.name) : [], failed };
    },
  };
}

// Android allows 255 bytes for a file name; this leaves room for the hash and the extension.
const MAX_NAME_BYTES = 200;

function shorten(name: string): string {
  const encoder = new TextEncoder();
  let bytes = 0;
  let short = '';
  for (const char of name) {
    bytes += encoder.encode(char).length;
    if (bytes > MAX_NAME_BYTES) break;
    short += char;
  }
  return short;
}
