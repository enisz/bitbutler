import { afterEach, describe, expect, it, vi } from 'vitest';
import { draftFromPathBuffer } from './parse-torrent.js';

const mockParseTorrent = vi.hoisted(() => vi.fn());

vi.mock('parse-torrent', () => ({
  default: mockParseTorrent,
}));

describe('draftFromPathBuffer', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('derives originalName from the file path basename', async () => {
    mockParseTorrent.mockReturnValue({ name: 'Test', length: 0, files: [] });

    const result = await draftFromPathBuffer(
      Buffer.from('fake'),
      '/downloads/my.torrent',
      'startup',
    );

    expect(result.originalName).toBe('my.torrent');
  });

  it('passes the full path as originalPath', async () => {
    mockParseTorrent.mockReturnValue({ name: 'Test', length: 0, files: [] });

    const result = await draftFromPathBuffer(
      Buffer.from('fake'),
      '/downloads/my.torrent',
      'startup',
    );

    expect(result.originalPath).toBe('/downloads/my.torrent');
  });

  it('passes the source through to the draft', async () => {
    mockParseTorrent.mockReturnValue({ name: 'Test', length: 0, files: [] });

    const result = await draftFromPathBuffer(
      Buffer.from('fake'),
      '/dl/t.torrent',
      'second-instance',
    );

    expect(result.source).toBe('second-instance');
  });
});
