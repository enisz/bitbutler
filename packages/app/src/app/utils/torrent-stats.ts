import { Torrent, TorrentState } from '../models/torrent.model';
import { getTrackers, normalizeTracker } from '../pages/main/tracker.utils';

const HOUR = 3600;
const DAY = 24 * HOUR;

/** Without activity for this long a download counts as stuck. */
export const STUCK_AFTER_SECONDS = DAY;
/** Without activity for this long a finished torrent counts as idle. */
export const IDLE_AFTER_SECONDS = 180 * DAY;

const FAILED_STATES: ReadonlySet<TorrentState> = new Set(['error', 'missingFiles']);
const STUCK_STATES: ReadonlySet<TorrentState> = new Set(['stalledDL', 'metaDL']);
const STOPPED_STATES: ReadonlySet<TorrentState> = new Set(['pausedDL', 'stoppedDL']);

export interface StatRow {
  key: string;
  /** Bytes on the disk. */
  size: number;
  count: number;
}

export type SpaceField = 'category' | 'tag' | 'tracker' | 'folder';

export interface DiskFit {
  result: 'fits' | 'short' | 'unknown';
  remaining: number;
  free: number | null;
}

export interface TrackerBalanceRow {
  tracker: string;
  uploaded: number;
  downloaded: number;
  /** Infinity when nothing was downloaded, null when nothing was uploaded either. */
  ratio: number | null;
}

export interface MonthRow {
  /** The first day of the month, local time. */
  month: Date;
  size: number;
  count: number;
}

export const positive = (value: number | null | undefined): number =>
  value != null && value > 0 ? value : 0;

const isFinished = (t: Torrent): boolean => (t.progress ?? 0) >= 1;

const trimSlash = (path: string | null | undefined): string =>
  (path ?? '').trim().replace(/[\\/]+$/, '');

/** Unix seconds. qBittorrent sends a value <= 0 where a date does not apply. */
export function lastActivity(t: Torrent): number {
  return Math.max(positive(t.last_activity), positive(t.added_on));
}

export function isFailed(t: Torrent): boolean {
  return FAILED_STATES.has(t.state);
}

export function isStuck(t: Torrent, now: number): boolean {
  const since = lastActivity(t);
  return STUCK_STATES.has(t.state) && since > 0 && now / 1000 - since >= STUCK_AFTER_SECONDS;
}

export function sizeOnDisk(t: Torrent): number {
  if (t.state === 'missingFiles') return 0;
  return Math.min(positive(t.completed), positive(t.size));
}

/**
 * The same for torrents of the same files.
 *
 * A torrent without a folder of its own reports the save path as its content path; that says
 * nothing about its files, so it stands alone.
 */
export function filesKey(t: Torrent): string {
  const path = trimSlash(t.content_path);
  const own = path !== '' && path !== trimSlash(t.save_path);
  return own ? `path:${path}` : `hash:${t.hash}`;
}

/** Torrents of the same files, for example uploaded to several trackers, oldest first. */
export function groupBySharedFiles(torrents: readonly Torrent[]): Torrent[][] {
  const groups = new Map<string, Torrent[]>();
  for (const t of torrents) {
    const key = filesKey(t);
    const group = groups.get(key);
    if (group) group.push(t);
    else groups.set(key, [t]);
  }
  for (const group of groups.values()) {
    if (group.length > 1) {
      group.sort(
        (a, b) => positive(a.added_on) - positive(b.added_on) || a.hash.localeCompare(b.hash),
      );
    }
  }
  return [...groups.values()];
}

const groupSize = (group: readonly Torrent[]): number => Math.max(...group.map(sizeOnDisk));

/** What the torrents take on the disk; shared files count once. */
export function totalSpace(groups: readonly Torrent[][]): number {
  return groups.reduce((sum, group) => sum + groupSize(group), 0);
}

export function trackerKeys(t: Torrent): string[] {
  const trackers = getTrackers(t);
  return [...new Set((trackers.length ? trackers : [null]).map(normalizeTracker))];
}

function tagKeys(t: Torrent): string[] {
  const tags = (t.tags ?? '').split(',').map((tag) => tag.trim());
  const named = [...new Set(tags.filter(Boolean))];
  return named.length ? named : [''];
}

/** The keys are those of the sidebar filters. */
const SPACE_KEYS: Record<SpaceField, (t: Torrent) => string[]> = {
  category: (t) => [(t.category ?? '').trim()],
  folder: (t) => [(t.save_path ?? '').trim() || '(none)'],
  tag: tagKeys,
  tracker: trackerKeys,
};

/**
 * Shared files count once, for their oldest torrent. By tracker and by tag they count for each of
 * theirs, so those rows can add up to more than the total.
 */
export function spaceBy(groups: readonly Torrent[][], field: SpaceField): StatRow[] {
  const rows = new Map<string, StatRow>();
  const row = (key: string): StatRow => {
    let found = rows.get(key);
    if (!found) rows.set(key, (found = { key, size: 0, count: 0 }));
    return found;
  };

  for (const group of groups) {
    for (const t of group) for (const key of SPACE_KEYS[field](t)) row(key).count++;
    const owners = field === 'tracker' || field === 'tag' ? group : group.slice(0, 1);
    for (const key of new Set(owners.flatMap(SPACE_KEYS[field]))) row(key).size += groupSize(group);
  }

  return [...rows.values()]
    .filter((r) => r.size > 0)
    .sort((a, b) => b.size - a.size || a.key.localeCompare(b.key));
}

/** Finished, long without activity, and so is every other torrent of the same files. */
export function idleGroups(groups: readonly Torrent[][], now: number): Torrent[][] {
  const isIdle = (t: Torrent): boolean => {
    const since = lastActivity(t);
    return isFinished(t) && !isFailed(t) && since > 0 && now / 1000 - since >= IDLE_AFTER_SECONDS;
  };
  return groups
    .filter((group) => group.every(isIdle))
    .sort((a, b) => groupSize(b) - groupSize(a) || a[0].name.localeCompare(b[0].name));
}

/** Whether the downloads that are not stopped fit on the disk of the default folder. */
export function diskFit(torrents: readonly Torrent[], freeSpace: number | undefined): DiskFit {
  let remaining = 0;
  for (const t of torrents) {
    if (isFinished(t) || isFailed(t) || STOPPED_STATES.has(t.state)) continue;
    remaining += positive(t.amount_left);
  }
  if (freeSpace == null || freeSpace < 0) return { result: 'unknown', remaining, free: null };
  return { result: remaining <= freeSpace ? 'fits' : 'short', remaining, free: freeSpace };
}

/** Highest upload first. */
export function trackerBalance(torrents: readonly Torrent[]): TrackerBalanceRow[] {
  const rows = new Map<string, TrackerBalanceRow>();
  for (const t of torrents) {
    for (const tracker of trackerKeys(t)) {
      let row = rows.get(tracker);
      if (!row) rows.set(tracker, (row = { tracker, uploaded: 0, downloaded: 0, ratio: null }));
      row.uploaded += positive(t.uploaded);
      row.downloaded += positive(t.downloaded);
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, ratio: ratioOf(r.uploaded, r.downloaded) }))
    .sort((a, b) => b.uploaded - a.uploaded || a.tracker.localeCompare(b.tracker));
}

export function ratioOf(uploaded: number, downloaded: number): number | null {
  if (downloaded > 0) return uploaded / downloaded;
  return uploaded > 0 ? Infinity : null;
}

/** The last `months` months with the current one at the end. Shared files count when first added. */
export function addedByMonth(
  groups: readonly Torrent[][],
  now: number,
  months: number = 12,
): MonthRow[] {
  const today = new Date(now);
  const rows: MonthRow[] = Array.from({ length: months }, (_, i) => ({
    month: new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1),
    size: 0,
    count: 0,
  }));
  const rowOf = (t: Torrent): MonthRow | undefined => {
    if (!positive(t.added_on)) return undefined;
    const added = new Date(t.added_on * 1000);
    const ago =
      (today.getFullYear() - added.getFullYear()) * 12 + today.getMonth() - added.getMonth();
    return rows[months - 1 - ago];
  };

  for (const group of groups) {
    for (const t of group) {
      const row = rowOf(t);
      if (row) row.count++;
    }
    const first = rowOf(group[0]);
    if (first) first.size += Math.max(...group.map((t) => positive(t.size)));
  }
  return rows;
}
