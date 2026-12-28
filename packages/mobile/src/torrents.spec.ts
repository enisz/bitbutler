import { QbBridgeError } from '@bitbutler/core/qb/errors.js';
import { exportTorrentFile } from '@bitbutler/core/qb/torrent-details.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTorrentFiles } from './torrents.js';

vi.mock('@bitbutler/core/qb/torrent-details.js', () => ({ exportTorrentFile: vi.fn() }));

const NAME = 'test.txt';
const TORRENT = `d4:infod6:lengthi2e4:name${NAME.length}:${NAME}12:piece lengthi16384e6:pieces20:${'a'.repeat(20)}ee`;

function setup() {
  const shareFiles = vi.fn(async (_: { name: string; data: Uint8Array }[]) => true);
  return { shareFiles, ...createTorrentFiles(shareFiles, () => false) };
}

describe('createTorrentFiles', () => {
  beforeEach(() => {
    vi.mocked(exportTorrentFile).mockReset();
  });

  describe('parse', () => {
    it('reads a torrent', async () => {
      const bytes = [...new TextEncoder().encode(TORRENT)];
      const draft = await setup().torrent.parse({ originalName: 'a.torrent', bytes });
      expect(draft).toMatchObject({
        source: 'manual',
        originalName: 'a.torrent',
        torrent: {
          name: NAME,
          totalSize: 2,
          files: [{ path: NAME, length: 2, index: 0 }],
          infoHashV1: expect.stringMatching(/^[0-9a-f]{40}$/),
        },
      });
    });

    it('reports what it cannot read', async () => {
      const { torrent } = setup();
      expect((await torrent.parse({ bytes: [1, 2, 3] })).error).toBeDefined();
      expect((await torrent.parse({})).error?.code).toBe('INVALID_PAYLOAD');
      expect((await torrent.parse({ path: '/a.torrent' })).error?.code).toBe('READ_FAILED');
    });
  });

  it('has no local folders', async () => {
    const { torrent } = setup();
    expect(await torrent.deleteFile({ path: '/a' })).toEqual({
      ok: false,
      error: 'Not available on this platform.',
    });
    expect(await torrent.scanFolder({ path: '/', recursive: true })).toEqual([]);
  });

  describe('saveTorrentFiles', () => {
    const items = [
      { hash: 'aaaaaaaa1', name: 'x' },
      { hash: 'bbbbbbbb2', name: 'x' },
    ];

    it('shares all files at once', async () => {
      vi.mocked(exportTorrentFile).mockImplementation(async (_, hash) =>
        Uint8Array.of(hash.charCodeAt(0)),
      );
      const { shareFiles, saveTorrentFiles } = setup();
      expect(await saveTorrentFiles({ serverId: 's', items })).toEqual({
        cancelled: false,
        savedPaths: ['x.torrent', 'x-bbbbbbbb.torrent'],
        failed: [],
      });
      expect(shareFiles.mock.calls).toEqual([
        [
          [
            { name: 'x.torrent', data: Uint8Array.of(97) },
            { name: 'x-bbbbbbbb.torrent', data: Uint8Array.of(98) },
          ],
        ],
      ]);
    });

    it('shortens a name that is too long for the file system', async () => {
      vi.mocked(exportTorrentFile).mockResolvedValue(Uint8Array.of(1));
      const name = '😀ж'.repeat(100);
      const { saveTorrentFiles } = setup();
      const { savedPaths } = await saveTorrentFiles({
        serverId: 's',
        items: items.map((item) => ({ ...item, name })),
      });
      expect(new Set(savedPaths).size).toBe(2);
      for (const path of savedPaths) {
        expect(new TextEncoder().encode(path).length).toBeLessThanOrEqual(255);
        expect(path).toMatch(/^(😀ж)+😀?(-bbbbbbbb)?\.torrent$/u);
      }
    });

    it('shares the rest when one fails', async () => {
      vi.mocked(exportTorrentFile)
        .mockRejectedValueOnce(new QbBridgeError('NOT_FOUND', 'Not Found', 404))
        .mockResolvedValueOnce(Uint8Array.of(1));
      const { shareFiles, saveTorrentFiles } = setup();
      const result = await saveTorrentFiles({ serverId: 's', items });
      expect(result.failed).toEqual([{ ...items[0], error: '404 Not Found' }]);
      expect(result.savedPaths).toHaveLength(1);
      expect(shareFiles).toHaveBeenCalledTimes(1);
    });

    it('does not open the sheet when all fail', async () => {
      vi.mocked(exportTorrentFile).mockRejectedValue(new Error('no'));
      const { shareFiles, saveTorrentFiles } = setup();
      const result = await saveTorrentFiles({ serverId: 's', items });
      expect(result).toMatchObject({ cancelled: false, savedPaths: [] });
      expect(result.failed).toHaveLength(2);
      expect(shareFiles).not.toHaveBeenCalled();
    });

    it('is cancelled by an empty list or a closed sheet', async () => {
      vi.mocked(exportTorrentFile).mockResolvedValue(Uint8Array.of(1));
      const { shareFiles, saveTorrentFiles } = setup();
      expect(await saveTorrentFiles({ serverId: 's', items: [] })).toMatchObject({
        cancelled: true,
      });
      shareFiles.mockResolvedValueOnce(false);
      expect(await saveTorrentFiles({ serverId: 's', items })).toEqual({
        cancelled: true,
        savedPaths: [],
        failed: [],
      });
    });
  });
});
