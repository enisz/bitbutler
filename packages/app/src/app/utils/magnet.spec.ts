import { parseMagnet } from './magnet';

const HEX = 'abcdef0123456789abcdef0123456789abcdef01';

describe('parseMagnet', () => {
  it('reads a hex btih as lowercase', () => {
    expect(parseMagnet(`magnet:?xt=urn:btih:${HEX.toUpperCase()}`)).toEqual({
      infoHash: HEX,
      name: null,
    });
  });

  it('reads a base32 btih as lowercase hex', () => {
    const base32 = 'VPG66AJDIVTYTK6N54ASGRLHRGV433YB';
    expect(parseMagnet(`magnet:?xt=urn:btih:${base32}`).infoHash).toBe(HEX);
    expect(parseMagnet(`magnet:?xt=urn:btih:${base32.toLowerCase()}`).infoHash).toBe(HEX);
  });

  it('reads the display name', () => {
    expect(parseMagnet(`magnet:?xt=urn:btih:${HEX}&dn=Ubuntu+26.04%20ISO`).name).toBe(
      'Ubuntu 26.04 ISO',
    );
  });

  it.each([
    ['a v2-only link', 'magnet:?xt=urn:btmh:1220' + 'a'.repeat(64)],
    ['an http URL', 'https://example.com/a.torrent'],
    ['garbage', 'hello'],
  ])('returns nulls for %s', (_label, link) => {
    expect(parseMagnet(link)).toEqual({ infoHash: null, name: null });
  });
});
