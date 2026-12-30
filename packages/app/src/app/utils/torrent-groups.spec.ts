import { Torrent } from '../models/torrent.model';
import { buildGroups, groupKey } from './torrent-groups';

const torrent = (patch: Partial<Torrent>): Torrent =>
  ({ hash: 'h', state: 'uploading', progress: 1, size: 0, ...patch }) as Torrent;

describe('groupKey', () => {
  it('category and tracker', () => {
    expect(groupKey(torrent({ category: ' Films ' }), 'category')).toBe('Films');
    expect(groupKey(torrent({}), 'category')).toBe('');
    expect(groupKey(torrent({ tracker: 'https://a.org/x\nhttps://b.org/x' }), 'tracker')).toBe(
      'a.org',
    );
    expect(groupKey(torrent({ tracker: '' }), 'tracker')).toBe('');
  });

  it('the order of the tags does not matter', () => {
    expect(groupKey(torrent({ tags: 'family, 4K' }), 'tag')).toBe('4K, family');
    expect(groupKey(torrent({ tags: '4K,family' }), 'tag')).toBe('4K, family');
    expect(groupKey(torrent({ tags: '4K' }), 'tag')).toBe('4K');
    expect(groupKey(torrent({ tags: '' }), 'tag')).toBe('');
  });

  it.each([
    ['missingFiles', 1, 'errored'],
    ['checkingResumeData', 0, 'checking'],
    ['stoppedUP', 1, 'stopped'],
    ['stalledDL', 0.5, 'downloading'],
    ['metaDL', 0, 'downloading'],
    ['stalledUP', 1, 'completed'],
    ['moving', 1, 'completed'],
    ['moving', 0.2, 'downloading'],
  ] as const)('state %s at %s is %s', (state, progress, expected) => {
    expect(groupKey(torrent({ state, progress }), 'state')).toBe(expected);
  });
});

describe('buildGroups', () => {
  const build = (torrents: Torrent[], closed: string[] = []) =>
    buildGroups(
      torrents,
      (t) => t,
      'category',
      new Set(closed),
      (key) => key || 'None',
    );

  it('sorts by name with the unnamed last, and keeps the order inside', () => {
    const groups = build([
      torrent({ hash: '1' }),
      torrent({ hash: '2', category: 'show 10' }),
      torrent({ hash: '3', category: 'Show 2' }),
      torrent({ hash: '4', category: 'show 10' }),
    ]);
    expect(groups.map((g) => [g.label, g.items.map((t) => t.hash)])).toEqual([
      ['Show 2', ['3']],
      ['show 10', ['2', '4']],
      ['None', ['1']],
    ]);
  });

  it('adds up what is known', () => {
    const [group] = build([
      torrent({ size: 100, dlspeed: 5, upspeed: 1 }),
      torrent({ size: -1, dlspeed: 0, upspeed: 2 }),
    ]);
    expect(group).toMatchObject({ size: 100, dlspeed: 5, upspeed: 3, closed: false });
  });

  it('marks the closed ones', () => {
    const torrents = [torrent({ category: 'a' }), torrent({ category: 'b' })];
    expect(build(torrents, ['b']).map((g) => g.closed)).toEqual([false, true]);
  });
});
