import { describe, expect, it } from 'vitest';
import { QbBridgeError } from '../qb/errors.js';
import { describeExportError, sanitizeFilename, torrentFileName } from './export-files.js';

describe('sanitizeFilename', () => {
  it.each([
    ['a/b:c', 'a_b_c'],
    ['', 'torrent'],
    ['  ', 'torrent'],
    ['ő "x"', 'ő _x_'],
  ])('turns %j into %j', (name, expected) => {
    expect(sanitizeFilename(name)).toBe(expected);
  });
});

describe('torrentFileName', () => {
  it('adds the hash to a name that is taken', () => {
    const used = new Set<string>();
    expect(torrentFileName({ hash: 'aaaaaaaa11', name: 'x' }, used)).toBe('x.torrent');
    expect(torrentFileName({ hash: 'bbbbbbbb22', name: 'x' }, used)).toBe('x-bbbbbbbb.torrent');
    expect([...used]).toEqual(['x.torrent', 'x-bbbbbbbb.torrent']);
  });

  it('cleans the hash too, since it comes from the server', () => {
    const used = new Set(['x.torrent']);
    expect(torrentFileName({ hash: '/../../a', name: 'x' }, used)).toBe('x-_.._.._a.torrent');
  });
});

describe('describeExportError', () => {
  it('shows the status of a qBittorrent error', () => {
    expect(describeExportError(new QbBridgeError('NOT_FOUND', 'Not Found', 404))).toBe(
      '404 Not Found',
    );
    expect(describeExportError(new Error('disk full'))).toBe('disk full');
    expect(describeExportError('text')).toBe('text');
  });
});
