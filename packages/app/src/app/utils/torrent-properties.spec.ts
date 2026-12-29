import { Torrent } from '../models/torrent.model';
import { sharedWith, stateGroups, summarize } from './torrent-properties';

let nextHash = 0;
const torrent = (patch: Partial<Torrent> = {}): Torrent => {
  const hash = `h${nextHash++}`;
  return {
    hash,
    state: 'stalledUP',
    size: 100,
    completed: 100,
    amount_left: 0,
    added_on: 1000,
    last_activity: 2000,
    save_path: '/downloads',
    content_path: `/downloads/${hash}`,
    uploaded: 0,
    downloaded: 0,
    ...patch,
  } as Torrent;
};

describe('torrent properties', () => {
  it('adds up the torrents', () => {
    const summary = summarize([
      torrent({ uploaded: 300, downloaded: 100, added_on: 500 }),
      torrent({ uploaded: 50, downloaded: 40, completed: 40, amount_left: 60, added_on: 900 }),
    ]);
    expect(summary).toEqual({
      onDisk: 140,
      size: 200,
      uploaded: 350,
      downloaded: 140,
      ratio: 2.5,
      remaining: 60,
      sharedSaving: 0,
      oldest: 500,
      newest: 900,
      lastActivity: 2000,
    });
  });

  it('counts shared files once', () => {
    const summary = summarize([
      torrent({ content_path: '/downloads/a' }),
      torrent({ content_path: '/downloads/a/' }),
      torrent({ size: 30, completed: 30 }),
    ]);
    expect(summary).toMatchObject({ onDisk: 130, size: 230, sharedSaving: 100, remaining: 0 });
  });

  it('copes with a torrent without metadata and dates', () => {
    const summary = summarize([
      torrent({ size: -1, completed: 0, amount_left: -1, added_on: 0, last_activity: -1 }),
    ]);
    expect(summary).toMatchObject({ onDisk: 0, size: 0, remaining: 0, ratio: null });
    expect(summary).toMatchObject({ oldest: null, newest: null, lastActivity: null });
  });

  it('groups the states in a fixed order, without the empty ones', () => {
    const states = ['error', 'stoppedUP', 'uploading', 'missingFiles', 'stalledUP'] as const;
    expect(stateGroups(states.map((state) => torrent({ state })))).toEqual([
      { kind: 'seeding', count: 2 },
      { kind: 'stopped', count: 1 },
      { kind: 'error', count: 2 },
    ]);
  });

  it('counts the other torrents of the same files', () => {
    const a = torrent({ content_path: '/downloads/a' });
    const b = torrent({ content_path: '/downloads/a' });
    expect(sharedWith(a, [a, b, torrent()])).toBe(1);
    expect(sharedWith(torrent(), [a, b])).toBe(0);
  });
});
