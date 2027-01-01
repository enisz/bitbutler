/**
 * An IP address with a port, as qBittorrent takes it: `1.2.3.4:6881` or `[2001:db8::1]:6881`. It does
 * not look up names.
 */
export function isPeerAddress(text: string): boolean {
  const [, host, port] = /^(\[.+\]|[\d.]+):(\d{1,5})$/.exec(text) ?? [];
  if (!host || Number(port) < 1 || Number(port) > 65535) return false;
  if (host.startsWith('[')) return URL.canParse(`http://${host}`);
  const parts = host.split('.');
  return (
    parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && +part < 256)
  );
}
