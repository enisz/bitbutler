import type { QbTorrentContent } from '@bitbutler/shared';
import mime from 'mime';

/** In the order in which they are shown. */
export const FILE_TYPES = ['video', 'audio', 'image', 'document', 'archive', 'other'] as const;
export type FileType = (typeof FILE_TYPES)[number];

export type FileTypeTotals = Record<FileType, { size: number; count: number }>;

/** Endings that `mime` does not know or puts somewhere else. Disk images count as archives. */
const EXTENSIONS: Partial<Record<FileType, string>> = {
  video: 'divx mp4 ogm rm rmvb',
  audio: 'ac3 ape dsf mka tak wv',
  document:
    'ass cue idx srt ssa sup json log rtf sql xml azw azw3 cbr cbz chm djvu epub fb2 mobi pdf ' +
    'doc docx odp ods odt ppt pptx xls xlsx',
  archive: '7z bz2 gz lz lzh par2 rar tar tgz xz zip zst dmg img iso mdf nrg',
};

/** The parts of a split archive: .r00, .s01, .z01, .001 */
const ARCHIVE_PART = /^([rsz]\d{2}|\d{3})$/;

/** By ending, filled as they come up. */
const cache = new Map<string, FileType>(
  FILE_TYPES.flatMap((type) =>
    (EXTENSIONS[type]?.split(' ') ?? []).map((extension) => [extension, type] as const),
  ),
);

/** qBittorrent can add its own ending to files that are not complete yet. */
export function withoutIncompleteEnding(name: string): string {
  return name.replace(/\.!qB$/i, '');
}

export function fileTypeOf(name: string): FileType {
  const base = withoutIncompleteEnding(name).replace(/^.*[\\/]/, '');
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return 'other';
  const extension = base.slice(dot + 1).toLowerCase();
  let type = cache.get(extension);
  if (!type) cache.set(extension, (type = typeOfExtension(extension)));
  return type;
}

function typeOfExtension(extension: string): FileType {
  if (ARCHIVE_PART.test(extension)) return 'archive';
  const main = mime.getType(extension)?.split('/')[0];
  if (main === 'video' || main === 'audio' || main === 'image') return main;
  return main === 'text' ? 'document' : 'other';
}

export function emptyTotals(): FileTypeTotals {
  return Object.fromEntries(
    FILE_TYPES.map((type) => [type, { size: 0, count: 0 }]),
  ) as FileTypeTotals;
}

/** New totals with the files added, without those that are not to be downloaded. */
export function addFiles(
  totals: FileTypeTotals,
  files: readonly Pick<QbTorrentContent, 'name' | 'size' | 'priority'>[],
): FileTypeTotals {
  const result = { ...totals };
  for (const file of files) {
    if (file.priority === 0) continue;
    const type = fileTypeOf(file.name);
    result[type] = {
      size: result[type].size + Math.max(0, file.size),
      count: result[type].count + 1,
    };
  }
  return result;
}
