const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?!$)|$)){4}$/;

/**
 * The address in the one form that qBittorrent stores it (an IPv6 address can be written in many
 * ways), or null for anything that is not an IP address.
 */
export function normalizeIp(text: string): string | null {
  const ip = text.trim();
  if (IPV4.test(ip)) return ip;
  if (!/^[\da-f:.]*:[\da-f:.]*$/i.test(ip)) return null;
  try {
    return new URL(`http://[${ip}]`).hostname.slice(1, -1);
  } catch {
    return null;
  }
}
