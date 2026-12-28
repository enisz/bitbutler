import type { ExportTorrentFileItem } from '@bitbutler/shared';
import { QbBridgeError } from '../qb/errors.js';

export function sanitizeFilename(name: string): string {
  return (name || 'torrent').replace(/[\\/:*?"<>|]/g, '_').trim() || 'torrent';
}

/** The file name of an exported torrent; its hash is added when `used` already has the name. */
export function torrentFileName(item: ExportTorrentFileItem, used: Set<string>): string {
  const base = sanitizeFilename(item.name);
  let filename = `${base}.torrent`;
  if (used.has(filename)) {
    filename = `${sanitizeFilename(`${base}-${item.hash.slice(0, 8)}`)}.torrent`;
  }
  used.add(filename);
  return filename;
}

export function describeExportError(err: unknown): string {
  if (err instanceof QbBridgeError && err.status) return `${err.status} ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}
