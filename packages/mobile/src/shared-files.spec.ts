import { describe, expect, it } from 'vitest';
import { fromBase64 } from './base64.js';
import { createFileSharing } from './shared-files.js';
import { createFakeFiles, createFakeShareSheet } from './testing/fake-files.js';

const FILES = [
  { name: 'a.torrent', data: Uint8Array.of(0, 255) },
  { name: 'b.torrent', data: Uint8Array.of(1) },
];

function setup() {
  const files = createFakeFiles();
  const sheet = createFakeShareSheet();
  return { files, sheet, share: createFileSharing(files, sheet) };
}

describe('createFileSharing', () => {
  it('writes the files to the cache and shares them', async () => {
    const { files, sheet, share } = setup();
    files.content.set('share/old.bbc', 'AA==');
    expect(await share(FILES)).toBe(true);
    expect([...files.content.keys()]).toEqual(['share/a.torrent', 'share/b.torrent']);
    expect(fromBase64(files.content.get('share/a.torrent')!)).toEqual(FILES[0].data);
    expect(files.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ directory: 'CACHE', recursive: true }),
    );
    expect(sheet.share).toHaveBeenCalledWith({
      files: ['file:///cache/share/a.torrent', 'file:///cache/share/b.torrent'],
    });
  });

  it('returns false when the sheet is closed', async () => {
    const { sheet, share } = setup();
    sheet.share.mockRejectedValueOnce(new Error('Share canceled'));
    expect(await share(FILES)).toBe(false);
  });

  it('passes other errors on', async () => {
    const { files, sheet, share } = setup();
    sheet.share.mockRejectedValueOnce(new Error('no app'));
    await expect(share(FILES)).rejects.toThrow('no app');
    files.rmdir.mockRejectedValueOnce(new Error('denied'));
    await expect(share(FILES)).rejects.toThrow('denied');
  });
});
