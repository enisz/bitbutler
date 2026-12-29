import { Torrent } from '../models/torrent.model';
import {
  addedByMonth,
  diskFit,
  groupBySharedFiles,
  idleGroups,
  isFailed,
  isStuck,
  lastActivity,
  sizeOnDisk,
  spaceBy,
  totalSpace,
  trackerBalance,
} from './torrent-stats';

const NOW = new Date(2026, 1, 15, 12).getTime();
const ago = (days: number): number => Math.floor(NOW / 1000 - days * 86400);

let nextHash = 0;
const torrent = (patch: Partial<Torrent> = {}): Torrent => {
  const hash = `h${nextHash++}`;
  return {
    hash,
    name: hash,
    state: 'stalledUP',
    progress: 1,
    size: 100,
    completed: 100,
    amount_left: 0,
    added_on: ago(300),
    last_activity: ago(1),
    category: '',
    tracker: '',
    save_path: '/downloads',
    content_path: `/downloads/${hash}`,
    uploaded: 0,
    downloaded: 0,
    ...patch,
  } as Torrent;
};

describe('torrent stats', () => {
  it('failed: an error or missing files', () => {
    expect(isFailed(torrent({ state: 'error' }))).toBe(true);
    expect(isFailed(torrent({ state: 'missingFiles' }))).toBe(true);
    expect(isFailed(torrent({ state: 'stalledDL' }))).toBe(false);
  });

  it('stuck: a waiting download without activity for a day', () => {
    expect(isStuck(torrent({ state: 'stalledDL', last_activity: ago(1) }), NOW)).toBe(true);
    expect(isStuck(torrent({ state: 'metaDL', last_activity: ago(2) }), NOW)).toBe(true);
    expect(isStuck(torrent({ state: 'stalledDL', last_activity: ago(0.9) }), NOW)).toBe(false);
    expect(isStuck(torrent({ state: 'stalledUP', last_activity: ago(9) }), NOW)).toBe(false);
    expect(isStuck(torrent({ state: 'stoppedDL', last_activity: ago(9) }), NOW)).toBe(false);
  });

  it('a just added download is not stuck, whatever its last activity says', () => {
    const t = torrent({ state: 'stalledDL', added_on: ago(0.1), last_activity: -1 });
    expect(lastActivity(t)).toBe(t.added_on);
    expect(isStuck(t, NOW)).toBe(false);
  });

  it('without any date a torrent is neither stuck nor idle', () => {
    const none = { added_on: 0, last_activity: 0 };
    expect(isStuck(torrent({ state: 'stalledDL', ...none }), NOW)).toBe(false);
    expect(idleGroups([[torrent(none)]], NOW)).toEqual([]);
  });

  it('size on disk is the downloaded part, and nothing for missing files or unknown sizes', () => {
    expect(sizeOnDisk(torrent({ size: 100, completed: 40 }))).toBe(40);
    expect(sizeOnDisk(torrent({ size: 100, completed: 140 }))).toBe(100);
    expect(sizeOnDisk(torrent({ size: -1, completed: 0 }))).toBe(0);
    expect(sizeOnDisk(torrent({ state: 'missingFiles' }))).toBe(0);
  });

  describe('groupBySharedFiles', () => {
    it('puts torrents with the same content path together, oldest first', () => {
      const young = torrent({ content_path: '/d/film/', added_on: ago(1) });
      const old = torrent({ content_path: '/d/film', added_on: ago(9) });
      const other = torrent();
      expect(groupBySharedFiles([young, old, other])).toEqual([[old, young], [other]]);
    });

    it('keeps torrents apart that have no folder of their own or no content path', () => {
      const loose = { save_path: '/d/', content_path: '/d' };
      const empty = { content_path: '' };
      const all = [torrent(loose), torrent(loose), torrent(empty), torrent(empty)];
      expect(groupBySharedFiles(all)).toHaveLength(4);
    });
  });

  describe('space', () => {
    const shared = '/d/film';
    const groups = groupBySharedFiles([
      torrent({ category: 'Films', tracker: 'https://a.org/x', content_path: shared }),
      torrent({
        category: 'Cross',
        tracker: 'https://b.org/x',
        content_path: shared,
        added_on: ago(5),
      }),
      torrent({ category: 'Films', tracker: 'https://a.org/y', size: 50, completed: 50 }),
      torrent({ save_path: '/other', size: 30, completed: 30 }),
    ]);

    it('counts shared files once in the total', () => {
      expect(totalSpace(groups)).toBe(180);
    });

    it('by category: shared files belong to the oldest torrent, the count is every torrent', () => {
      expect(spaceBy(groups, 'category')).toEqual([
        { key: 'Films', size: 150, count: 2 },
        { key: '', size: 30, count: 1 },
      ]);
    });

    it('by folder: the save path', () => {
      expect(spaceBy(groups, 'folder')).toEqual([
        { key: '/downloads', size: 150, count: 3 },
        { key: '/other', size: 30, count: 1 },
      ]);
    });

    it('by tracker: shared files count for each of their trackers', () => {
      expect(spaceBy(groups, 'tracker')).toEqual([
        { key: 'a.org', size: 150, count: 2 },
        { key: 'b.org', size: 100, count: 1 },
        { key: '(none)', size: 30, count: 1 },
      ]);
    });

    it('two torrents of the same files on one tracker count once there', () => {
      const twice = { tracker: 'https://a.org/x', content_path: shared };
      expect(spaceBy(groupBySharedFiles([torrent(twice), torrent(twice)]), 'tracker')).toEqual([
        { key: 'a.org', size: 100, count: 2 },
      ]);
    });
  });

  describe('idle', () => {
    it('finished and without activity for 180 days, largest first', () => {
      const small = torrent({ last_activity: ago(200), size: 10, completed: 10 });
      const large = torrent({ last_activity: ago(181) });
      const recent = torrent({ last_activity: ago(179) });
      const unfinished = torrent({ last_activity: ago(200), progress: 0.5 });
      const groups = groupBySharedFiles([small, large, recent, unfinished]);
      expect(idleGroups(groups, NOW)).toEqual([[large], [small]]);
    });

    it('leaves out files that another torrent still uses', () => {
      const idle = torrent({ last_activity: ago(200), content_path: '/d/film' });
      const active = torrent({ last_activity: ago(1), content_path: '/d/film' });
      expect(idleGroups(groupBySharedFiles([idle, active]), NOW)).toEqual([]);
    });
  });

  describe('diskFit', () => {
    const downloading = torrent({ state: 'downloading', progress: 0.5, amount_left: 60 });

    it('compares what is left with the free space', () => {
      expect(diskFit([downloading], 60)).toEqual({ result: 'fits', remaining: 60, free: 60 });
      expect(diskFit([downloading], 59)).toEqual({ result: 'short', remaining: 60, free: 59 });
    });

    it('ignores stopped, failed and finished torrents and unknown sizes', () => {
      const ignored = [
        torrent({ state: 'stoppedDL', progress: 0.5, amount_left: 60 }),
        torrent({ state: 'pausedDL', progress: 0.5, amount_left: 60 }),
        torrent({ state: 'error', progress: 0.5, amount_left: 60 }),
        torrent({ state: 'metaDL', progress: 0, amount_left: -1 }),
        torrent({ amount_left: 60 }),
      ];
      expect(diskFit(ignored, 10).remaining).toBe(0);
    });

    it('is unknown when the server did not tell the free space', () => {
      expect(diskFit([downloading], undefined).result).toBe('unknown');
      expect(diskFit([downloading], -1).result).toBe('unknown');
    });
  });

  it('trackerBalance adds up per tracker and copes with nothing downloaded', () => {
    const rows = trackerBalance([
      torrent({ tracker: 'https://a.org/x', uploaded: 30, downloaded: 20 }),
      torrent({ tracker: 'https://a.org/y', uploaded: 10, downloaded: 20 }),
      torrent({ tracker: 'https://b.org/x', uploaded: 5, downloaded: 0 }),
      torrent(),
    ]);
    expect(rows).toEqual([
      { tracker: 'a.org', uploaded: 40, downloaded: 40, ratio: 1 },
      { tracker: 'b.org', uploaded: 5, downloaded: 0, ratio: Infinity },
      { tracker: '(none)', uploaded: 0, downloaded: 0, ratio: null },
    ]);
  });

  describe('addedByMonth', () => {
    const on = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime() / 1000;

    it('covers twelve months across the turn of the year', () => {
      const rows = addedByMonth([], NOW);
      expect(rows).toHaveLength(12);
      expect(rows[0].month).toEqual(new Date(2025, 2, 1));
      expect(rows[11].month).toEqual(new Date(2026, 1, 1));
    });

    it('puts the size in the month of adding and ignores older, future and unknown dates', () => {
      const groups = groupBySharedFiles([
        torrent({ added_on: on(2026, 2, 1), size: 5 }),
        torrent({ added_on: on(2025, 12, 31), size: 7 }),
        torrent({ added_on: on(2025, 2, 28), size: 100 }),
        torrent({ added_on: on(2026, 3, 1), size: 100 }),
        torrent({ added_on: 0, size: 100 }),
      ]);
      const rows = addedByMonth(groups, NOW);
      expect(rows.map((r) => r.size)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 5]);
    });

    it('counts shared files in the month they first arrived', () => {
      const path = { content_path: '/d/film' };
      const rows = addedByMonth(
        groupBySharedFiles([
          torrent({ added_on: on(2026, 2, 3), ...path }),
          torrent({ added_on: on(2026, 1, 3), ...path }),
        ]),
        NOW,
      );
      expect(rows.slice(-2).map((r) => [r.size, r.count])).toEqual([
        [100, 1],
        [0, 1],
      ]);
    });
  });
});

describe('space by tag', () => {
  it('counts a torrent for each of its tags, and one without tags apart', () => {
    const groups = groupBySharedFiles([
      torrent({ tags: 'a, b' }),
      torrent({ tags: 'b', size: 10, completed: 10 }),
      torrent({ tags: '', size: 1, completed: 1 }),
    ]);
    expect(spaceBy(groups, 'tag')).toEqual([
      { key: 'b', size: 110, count: 2 },
      { key: 'a', size: 100, count: 1 },
      { key: '', size: 1, count: 1 },
    ]);
  });
});
