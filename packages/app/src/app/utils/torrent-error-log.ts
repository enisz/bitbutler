import { QbLogEntry, QbLogMessageType } from '../models/qbittorrent.model';
import { Torrent } from '../models/torrent.model';

type LoggedTorrent = Pick<Torrent, 'name' | 'content_path' | 'save_path' | 'download_path'>;

/** The log is in the language of the server, and the translations use different quotation marks. */
const QUOTES = '"“”„«»「」『』';

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizePath = (path: string): string => path.replace(/\\/g, '/').replace(/\/+$/, '');

/**
 * The path of the files, unless it is the folder that the torrent shares with others: a torrent of
 * several files without a folder of its own.
 */
function ownPath({ content_path, save_path, download_path }: LoggedTorrent): string {
  const path = normalizePath(content_path);
  return path === normalizePath(save_path) || path === normalizePath(download_path) ? '' : path;
}

/**
 * The latest warning or error about the torrent. The log has no hash, so the path decides, and the
 * whole name in quotation marks where no entry has the path (the torrent was moved since).
 */
export function findTorrentErrorLog(
  entries: readonly QbLogEntry[],
  torrent: LoggedTorrent,
): QbLogEntry | null {
  const problems = entries.filter(
    (e) => e.type === QbLogMessageType.Warning || e.type === QbLogMessageType.Critical,
  );
  const latest = (pattern: RegExp): QbLogEntry | null =>
    problems
      .filter((e) => pattern.test(e.message.replace(/\\/g, '/')))
      .reduce<QbLogEntry | null>((a, b) => (a && a.id > b.id ? a : b), null);

  const path = ownPath(torrent);
  const byPath =
    path &&
    latest(new RegExp(`[${QUOTES}(\\s]${escapeRegExp(path)}(?:/|\\.!qB|\\s?[${QUOTES}])`, 'u'));
  if (byPath) return byPath;

  const name = torrent.name.replace(/\\/g, '/');
  return name
    ? latest(new RegExp(`[${QUOTES}]\\s?${escapeRegExp(name)}\\s?[${QUOTES}]`, 'u'))
    : null;
}
