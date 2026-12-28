import { QbLogMessageType } from '../../../models/qbittorrent.model';
import { LOG_LEVELS, filterLog, logLevel, mayHoldSecret, toSeconds } from './server-log.model';

describe('server log model', () => {
  it.each([
    "RSS feed at 'https://tracker.test/rss.php?key=0123abcd' updated.",
    'https://tracker.test/announce?passkey=0123',
    'https://tracker.test/dl?id=1&authkey=0123&torrent_pass=4',
    'https://indexer.test/api?apikey=0123',
  ])('sees a secret in: %s', (message) => {
    expect(mayHoldSecret(message)).toBe(true);
  });

  it.each([
    'Added new torrent. Torrent: "Monkey Island"',
    'Mechanical Keyboard key switches',
    'WebAPI login success. IP: ::ffff:192.168.50.58',
    'https://tracker.test/?key=&id=3',
  ])('sees none in: %s', (message) => {
    expect(mayHoldSecret(message)).toBe(false);
  });

  it('reads seconds and the milliseconds of older versions', () => {
    expect(toSeconds(1798464423)).toBe(1798464423);
    expect(toSeconds(1798464423000)).toBe(1798464423);
  });

  it('treats an unknown level as normal', () => {
    expect(logLevel(16 as QbLogMessageType).id).toBe('normal');
  });

  it('filters by level and by text, ignoring case', () => {
    const entries = [
      { id: 2, message: 'RSS updated', timestamp: 2, type: QbLogMessageType.Normal },
      { id: 1, message: 'RSS failed', timestamp: 1, type: QbLogMessageType.Warning },
    ];
    const all = new Set(LOG_LEVELS.map((level) => level.type));
    expect(filterLog(entries, all, ' ')).toBe(entries);
    expect(filterLog(entries, all, 'rss F').map((e) => e.id)).toEqual([1]);
    expect(filterLog(entries, new Set([QbLogMessageType.Normal]), '').map((e) => e.id)).toEqual([
      2,
    ]);
  });
});
