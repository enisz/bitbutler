import { QbTorrentContent } from '../models/torrent.model';
import {
  Piece,
  countPieces,
  markSkipped,
  pieceGrid,
  runsPath,
  squarePath,
  toPieceFiles,
} from './pieces';

const file = (name: string, range: number[], priority = 1): QbTorrentContent =>
  ({ name, piece_range: range, priority }) as QbTorrentContent;

describe('toPieceFiles', () => {
  it('leaves out the common folder and the files without pieces', () => {
    expect(
      toPieceFiles([
        file('Show/E01.mkv', [0, 3]),
        file('Show/Extras/a.mkv', [3, 5], 0),
        file('Show/empty.txt', [6, 5]),
        file('Show/old.txt', []),
      ]),
    ).toEqual([
      { name: 'E01.mkv', first: 0, last: 3, wanted: true },
      { name: 'Extras/a.mkv', first: 3, last: 5, wanted: false },
    ]);
  });

  it('keeps the folders when not every file is in the same one', () => {
    const names = toPieceFiles([file('a/1', [0, 0]), file('b/2', [1, 1])]).map((f) => f.name);
    expect(names).toEqual(['a/1', 'b/2']);
    expect(toPieceFiles([file('single.iso', [0, 9])])[0].name).toBe('single.iso');
    expect(toPieceFiles([])).toEqual([]);
  });
});

describe('markSkipped', () => {
  it('marks only what is missing and in no wanted file', () => {
    const files = toPieceFiles([file('a', [0, 1]), file('b', [1, 4], 0)]);
    // Piece 1 is shared with a wanted file, piece 3 was downloaded before.
    expect(markSkipped([2, 0, 0, 2, 0], files)).toEqual([
      Piece.Have,
      Piece.Missing,
      Piece.Skipped,
      Piece.Have,
      Piece.Skipped,
    ]);
  });

  it('changes nothing without files', () => {
    expect(markSkipped([0, 1, 2], [])).toEqual([0, 1, 2]);
  });
});

describe('countPieces', () => {
  it('counts everywhere or in a range', () => {
    expect(countPieces([2, 0, 2, 2], Piece.Have)).toBe(3);
    expect(countPieces([2, 0, 2, 2], Piece.Have, { first: 0, last: 2 })).toBe(2);
  });
});

describe('runsPath', () => {
  it('has one bar for each run', () => {
    expect(runsPath([2, 2, 0, 1, 2], Piece.Have)).toBe('M0 0H2V1H0zM4 0H5V1H4z');
    expect(runsPath([0, 0], Piece.Have)).toBe('');
  });
});

describe('pieceGrid', () => {
  const limits = { min: 12, max: 20 };

  it('takes the largest squares that fit', () => {
    expect(pieceGrid(100, 200, 400, limits)).toEqual({ columns: 10, rows: 10, size: 20 });
    const grid = pieceGrid(600, 400, 300, limits);
    expect(grid.size).toBeLessThan(20);
    expect(grid.rows * grid.size).toBeLessThanOrEqual(300);
  });

  it('takes the smallest ones when it has to scroll', () => {
    expect(pieceGrid(24729, 600, 400, limits)).toEqual({ columns: 50, rows: 495, size: 12 });
  });

  it('survives a width of one square', () => {
    expect(pieceGrid(3, 5, 100, limits).columns).toBe(1);
  });
});

describe('squarePath', () => {
  it('starts at its place in the grid', () => {
    expect(squarePath(0, 0, 12)).toMatch(/^M2\.5 0h5a/);
    expect(squarePath(2, 1, 12)).toMatch(/^M26\.5 12h/);
  });
});
