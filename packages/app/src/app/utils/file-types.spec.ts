import { addFiles, emptyTotals, fileTypeOf } from './file-types';

describe('file types', () => {
  it.each([
    ['Show/Season 1/e01.MKV', 'video'],
    ['a.mp4', 'video'],
    ['a.ts', 'video'],
    ['a.mkv.!qB', 'video'],
    ['a.flac', 'audio'],
    ['cover.jpg', 'image'],
    ['a.srt', 'document'],
    ['a.ass', 'document'],
    ['a.nfo', 'document'],
    ['book.epub', 'document'],
    ['a.rar', 'archive'],
    ['a.r07', 'archive'],
    ['a.7z.001', 'archive'],
    ['debian.iso', 'archive'],
    ['setup.exe', 'other'],
    ['folder.mkv/README', 'other'],
    ['.jpg', 'other'],
    ['a.constructor', 'other'],
    ['', 'other'],
  ])('%s is %s', (name, type) => {
    expect(fileTypeOf(name)).toBe(type);
  });

  it('adds the files by type, without the ones that are not downloaded', () => {
    const before = addFiles(emptyTotals(), [{ name: 'a.mkv', size: 10, priority: 1 }]);
    const after = addFiles(before, [
      { name: 'b.mkv', size: 5, priority: 7 },
      { name: 'c.mkv', size: 99, priority: 0 },
      { name: 'd.txt', size: -1, priority: 1 },
    ]);
    expect(after.video).toEqual({ size: 15, count: 2 });
    expect(after.document).toEqual({ size: 0, count: 1 });
    expect(before.video).toEqual({ size: 10, count: 1 });
  });
});
