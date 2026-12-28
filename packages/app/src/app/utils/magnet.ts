const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The v1 info hash and display name of a magnet link; null for whatever it does not carry. */
export function parseMagnet(link: string): { infoHash: string | null; name: string | null } {
  if (!/^magnet:\?/i.test(link)) return { infoHash: null, name: null };

  const params = new URLSearchParams(link.slice('magnet:?'.length));
  const btih = params
    .getAll('xt')
    .map((xt) => /^urn:btih:(.*)$/i.exec(xt)?.[1])
    .find((value) => value !== undefined);

  return { infoHash: toHexHash(btih ?? ''), name: params.get('dn') || null };
}

function toHexHash(value: string): string | null {
  if (/^[0-9a-f]{40}$/i.test(value)) return value.toLowerCase();
  if (!/^[a-z2-7]{32}$/i.test(value)) return null;

  // 32 base32 characters are exactly 160 bits; every 4 of those are one hex digit.
  const bits = Array.from(value.toUpperCase(), (char) =>
    BASE32.indexOf(char).toString(2).padStart(5, '0'),
  ).join('');
  return bits.replace(/.{4}/g, (nibble) => parseInt(nibble, 2).toString(16));
}
