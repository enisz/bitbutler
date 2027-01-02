import { QbLogEntry, QbLogMessageType } from '../models/qbittorrent.model';
import { findTorrentErrorLog } from './torrent-error-log';

const torrent = (content_path: string, name = 'Film', save_path = '/dl', download_path = '') => ({
  name,
  content_path,
  save_path,
  download_path,
});

const entry = (
  name: string,
  file: string,
  id = 1,
  type: QbLogMessageType = QbLogMessageType.Warning,
): QbLogEntry => ({
  id,
  message: `File error alert. Torrent: "${name}". File: "${file}". Reason: "error: Permission denied"`,
  timestamp: 1700000000,
  type,
});

describe('findTorrentErrorLog', () => {
  it.each([
    ['a file in the folder of the torrent', '/dl/Film', '/dl/Film/a.mkv'],
    ['a single file', '/dl/Film.mkv', '/dl/Film.mkv'],
    ['a single file that is not complete', '/dl/Film.mkv', '/dl/Film.mkv.!qB'],
    ['a path of Windows', 'D:\\dl\\Film', 'D:/dl/Film/a.mkv'],
    ['characters with a meaning in a pattern', '/dl/[x] Film (1+1)', '/dl/[x] Film (1+1)/a.mkv'],
  ])('finds %s by the path, even under an old name', (_, path, file) => {
    expect(findTorrentErrorLog([entry('Old name', file)], torrent(path))?.id).toBe(1);
  });

  it('leaves out a torrent whose name or path only starts or ends the same', () => {
    const entries = [
      entry('Film 2', '/dl/Film 2/a.mkv'),
      entry('The Film', '/mnt/dl/Film/a.mkv'),
      entry('Film.mkv', '/dl/Film.mkv'),
    ];
    expect(findTorrentErrorLog(entries, torrent('/dl/Film'))).toBeNull();
  });

  it('prefers the path to a later entry of a torrent with the same name', () => {
    const entries = [entry('Film', '/dl/Film/a.mkv', 1), entry('Film', '/other/Film/a.mkv', 2)];
    expect(findTorrentErrorLog(entries, torrent('/dl/Film'))?.id).toBe(1);
  });

  it('goes by the name when the torrent was moved', () => {
    expect(findTorrentErrorLog([entry('Film', '/old/Film/a.mkv')], torrent('/dl/Film'))?.id).toBe(
      1,
    );
  });

  it.each([
    ['save path', '/dl/', ''],
    ['download path', '/done', '/dl'],
  ])('does not go by a path that is only the %s', (_, savePath, downloadPath) => {
    const own = torrent('/dl', 'Film', savePath, downloadPath);
    expect(findTorrentErrorLog([entry('Other', '/dl/Other/a.mkv')], own)).toBeNull();
    expect(findTorrentErrorLog([entry('Film', '/dl/a.mkv')], own)?.id).toBe(1);
  });

  it.each(['„Film”', '« Film »', '“Film”'])('knows the quotation marks in %s', (quoted) => {
    const translated = { ...entry('', ''), message: `Hiba. Torrent: ${quoted}.` };
    expect(findTorrentErrorLog([translated], torrent(''))?.id).toBe(1);
  });

  it('takes the latest warning or error', () => {
    const file = '/dl/Film/a.mkv';
    const entries = [
      entry('Film', file, 2),
      entry('Film', file, 3, QbLogMessageType.Critical),
      entry('Film', file, 1),
      entry('Film', file, 4, QbLogMessageType.Info),
    ];
    expect(findTorrentErrorLog(entries, torrent('/dl/Film'))?.id).toBe(3);
  });
});
