import { parseTorrentBufferToDraft } from '@bitbutler/core/torrents/parse-torrent.js';
import type { TorrentDraft, TorrentDraftSource } from '@bitbutler/shared';
import path from 'node:path';

export async function draftFromPathBuffer(
  buffer: Buffer,
  filePath: string,
  source: TorrentDraftSource,
): Promise<TorrentDraft> {
  return parseTorrentBufferToDraft(buffer, {
    source,
    originalPath: filePath,
    originalName: path.basename(filePath),
  });
}
