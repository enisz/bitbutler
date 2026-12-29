const PARTS = /^((?:https?|ftp):\/\/)([^/?#]+)(.*)$/i;

/** Encodes what an address may not contain and leaves the sequences that are encoded already. */
const encode = (text: string): string =>
  encodeURI(text).replace(/%25([0-9a-f]{2})/gi, (_match, hex: string) => `%${hex}`);

/**
 * An address in the form that qBittorrent accepts for a web seed, or null when it is not an http,
 * https or ftp address. qBittorrent lists the addresses with spaces and accents but refuses them
 * like that, so the ones from its list go through here too. `URL` only checks the address and its
 * host: what it serializes can differ (a slash after the host, no default port), and qBittorrent
 * would not find the address in its list.
 */
export function webSeedUrl(text: string): string | null {
  const trimmed = (text ?? '').trim();
  const parts = PARTS.exec(trimmed);
  if (!parts) return null;
  const [, scheme, authority, rest] = parts;
  try {
    const { hostname } = new URL(trimmed);
    const at = authority.lastIndexOf('@') + 1;
    const host = authority.slice(at);
    const port = /:\d*$/.exec(host)?.[0] ?? '';
    // Only an accented name changes, to the form that the DNS knows.
    const asciiHost = /[^\x20-\x7e]/.test(host) ? hostname + port : host;
    return scheme + encode(authority.slice(0, at)) + asciiHost + encode(rest);
  } catch {
    return null;
  }
}
