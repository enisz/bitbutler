import { QbTorrentContent, QbTorrentContentPriority } from '../models/torrent.model';

/** The first three are the states qBittorrent gives. */
export enum Piece {
  Missing = 0,
  Downloading = 1,
  Have = 2,
  /** Missing, and only in files that are not downloaded. */
  Skipped = 3,
}

export interface PieceFile {
  name: string;
  /** The first and the last piece of the file; neighbors can share a piece. */
  first: number;
  last: number;
  wanted: boolean;
}

/** The files with their pieces, named without the folder that holds all of them. */
export function toPieceFiles(files: readonly QbTorrentContent[]): PieceFile[] {
  const root = files[0]?.name.slice(0, files[0].name.indexOf('/') + 1);
  const cut = root && files.every(({ name }) => name.startsWith(root)) ? root.length : 0;
  return files.flatMap(({ name, piece_range: range, priority }) =>
    range?.length === 2 && range[0] <= range[1]
      ? [
          {
            name: name.slice(cut),
            first: range[0],
            last: range[1],
            wanted: priority !== QbTorrentContentPriority.DO_NOT_DOWNLOAD,
          },
        ]
      : [],
  );
}

/** Marks the missing pieces that no wanted file needs. */
export function markSkipped(states: readonly number[], files: readonly PieceFile[]): Piece[] {
  const pieces: Piece[] = [...states];
  if (files.every(({ wanted }) => wanted)) return pieces;
  const needed = new Uint8Array(states.length);
  for (const { first, last, wanted } of files) if (wanted) needed.fill(1, first, last + 1);
  for (const { first, last, wanted } of files) {
    if (wanted) continue;
    for (let i = first; i <= last && i < pieces.length; i++)
      if (!needed[i] && pieces[i] === Piece.Missing) pieces[i] = Piece.Skipped;
  }
  return pieces;
}

export function countPieces(
  pieces: readonly Piece[],
  piece: Piece,
  { first, last }: { first: number; last: number } = { first: 0, last: pieces.length - 1 },
): number {
  let count = 0;
  for (let i = first; i <= last; i++) if (pieces[i] === piece) count++;
  return count;
}

/** An SVG path with a bar for every run of the piece: one unit wide for each, one unit high. */
export function runsPath(pieces: readonly number[], piece: Piece): string {
  let path = '';
  for (let i = 0; i < pieces.length; i++) {
    if (pieces[i] !== piece) continue;
    const start = i;
    while (pieces[i + 1] === piece) i++;
    path += `M${start} 0H${i + 1}V1H${start}z`;
  }
  return path;
}

export interface PieceGrid {
  columns: number;
  rows: number;
  /** The side of a square with the gap after it, in pixels. */
  size: number;
}

/** The largest squares with which everything fits in the height; the smallest ones if nothing does. */
export function pieceGrid(
  count: number,
  width: number,
  height: number,
  { min, max }: { min: number; max: number },
): PieceGrid {
  for (let side = max; ; side--) {
    const columns = Math.max(1, Math.floor(width / side));
    const rows = Math.ceil(count / columns);
    const size = width / columns;
    if (side <= min || rows * size <= height) return { columns, rows, size };
  }
}

const px = (value: number): string => String(Math.round(value * 10) / 10);

/** The path of one square at the column and row; `inset` leaves room for the line of an outline. */
export function squarePath(column: number, row: number, size: number, inset = 0): string {
  const side = size - (size > 16 ? 3 : 2) - 2 * inset;
  const r = Math.min(3, side / 4);
  const line = px(side - 2 * r);
  const arc = (x: number, y: number): string => `a${px(r)} ${px(r)} 0 0 1 ${px(x)} ${px(y)}`;
  return (
    `M${px(column * size + inset + r)} ${px(row * size + inset)}h${line}${arc(r, r)}v${line}` +
    `${arc(-r, r)}h-${line}${arc(-r, -r)}v-${line}${arc(r, -r)}z`
  );
}
