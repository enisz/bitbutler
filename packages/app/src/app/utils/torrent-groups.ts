import type { ListGroup } from '../models/torrent-list-grid.model';
import { Torrent, TorrentState } from '../models/torrent.model';
import { getTrackers, normalizeTracker } from '../pages/main/tracker.utils';
import { positive } from './torrent-stats';

/** One heading of the grouped torrent list. The numbers are of what the filters show. */
export interface TorrentGroup<T = Torrent> {
  /** Empty for the torrents without a category, tracker or tag. */
  key: string;
  label: string;
  items: T[];
  size: number;
  dlspeed: number;
  upspeed: number;
  closed: boolean;
}

/** The statuses of the sidebar that do not overlap: each torrent is in one of them. */
const STATE_KEYS: Partial<Record<TorrentState, string>> = {
  error: 'errored',
  missingFiles: 'errored',
  checkingDL: 'checking',
  checkingUP: 'checking',
  checkingResumeData: 'checking',
  pausedDL: 'stopped',
  pausedUP: 'stopped',
  stoppedDL: 'stopped',
  stoppedUP: 'stopped',
};

const LABEL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Several tags make one group of their own, whatever their order. */
function tagKey(tags: string | undefined): string {
  if (!tags) return '';
  if (!tags.includes(',')) return tags.trim();
  const list = tags.split(',').map((tag) => tag.trim());
  return [...new Set(list.filter(Boolean))].sort(LABEL_COLLATOR.compare).join(', ');
}

export function groupKey(torrent: Torrent, by: ListGroup): string {
  switch (by) {
    case 'category':
      return (torrent.category ?? '').trim();
    case 'tracker': {
      const [first] = getTrackers(torrent);
      return first ? normalizeTracker(first) : '';
    }
    case 'tag':
      return tagKey(torrent.tags);
    case 'state':
      return STATE_KEYS[torrent.state] ?? (torrent.progress < 1 ? 'downloading' : 'completed');
  }
}

/** The groups by name, the one without a name last. The items keep their order. */
export function buildGroups<T>(
  items: readonly T[],
  torrentOf: (item: T) => Torrent,
  by: ListGroup,
  closed: ReadonlySet<string>,
  labelOf: (key: string) => string,
): TorrentGroup<T>[] {
  const groups = new Map<string, TorrentGroup<T>>();
  for (const item of items) {
    const torrent = torrentOf(item);
    const key = groupKey(torrent, by);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        label: labelOf(key),
        items: [],
        size: 0,
        dlspeed: 0,
        upspeed: 0,
        closed: closed.has(key),
      };
      groups.set(key, group);
    }
    group.items.push(item);
    group.size += positive(torrent.size);
    group.dlspeed += positive(torrent.dlspeed);
    group.upspeed += positive(torrent.upspeed);
  }
  return [...groups.values()].sort((a, b) =>
    a.key === '' ? 1 : b.key === '' ? -1 : LABEL_COLLATOR.compare(a.label, b.label),
  );
}
