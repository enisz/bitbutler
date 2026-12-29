import { Torrent } from '../models/torrent.model';
import { StateKind, stateKind } from './state-kind';
import { filesKey, groupBySharedFiles, positive, ratioOf, totalSpace } from './torrent-stats';

export interface TorrentSummary {
  /** Shared files count once. */
  onDisk: number;
  /** The sizes added up, shared files as often as they occur. */
  size: number;
  uploaded: number;
  downloaded: number;
  /** Infinity when nothing was downloaded, null when nothing was uploaded either. */
  ratio: number | null;
  remaining: number;
  /** What the shared files would take on top if each torrent had its own copy. */
  sharedSaving: number;
  /** Unix seconds, null where no torrent has the date. */
  oldest: number | null;
  newest: number | null;
  lastActivity: number | null;
}

export interface StateGroup {
  kind: StateKind;
  count: number;
}

const STATE_ORDER: readonly StateKind[] = [
  'seeding',
  'downloading',
  'stalled',
  'queued',
  'checking',
  'stopped',
  'error',
  'other',
];

export function summarize(torrents: readonly Torrent[]): TorrentSummary {
  const groups = groupBySharedFiles(torrents);
  let size = 0;
  let uploaded = 0;
  let downloaded = 0;
  let oldest = Infinity;
  let newest = 0;
  let lastActivity = 0;
  for (const t of torrents) {
    size += positive(t.size);
    uploaded += positive(t.uploaded);
    downloaded += positive(t.downloaded);
    const added = positive(t.added_on);
    if (added) oldest = Math.min(oldest, added);
    newest = Math.max(newest, added);
    lastActivity = Math.max(lastActivity, positive(t.last_activity));
  }

  let ownSize = 0;
  let remaining = 0;
  for (const group of groups) {
    ownSize += Math.max(...group.map((t) => positive(t.size)));
    remaining += Math.min(...group.map((t) => positive(t.amount_left)));
  }

  return {
    onDisk: totalSpace(groups),
    size,
    uploaded,
    downloaded,
    ratio: ratioOf(uploaded, downloaded),
    remaining,
    sharedSaving: size - ownSize,
    oldest: oldest === Infinity ? null : oldest,
    newest: newest || null,
    lastActivity: lastActivity || null,
  };
}

/** How many torrents are in each state, only those that occur. */
export function stateGroups(torrents: readonly Torrent[]): StateGroup[] {
  const counts = new Map<StateKind, number>();
  for (const t of torrents) {
    const kind = stateKind(t.state);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return STATE_ORDER.flatMap((kind) => {
    const count = counts.get(kind);
    return count ? [{ kind, count }] : [];
  });
}

/** How many other torrents use the files of this one. */
export function sharedWith(torrent: Torrent, all: Iterable<Torrent>): number {
  const key = filesKey(torrent);
  let count = 0;
  for (const t of all) if (t.hash !== torrent.hash && filesKey(t) === key) count++;
  return count;
}
