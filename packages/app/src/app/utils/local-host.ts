const LOCAL_SUFFIX = /\.(local|lan|home|internal|localdomain|home\.arpa)$/i;
const PRIVATE_IPV4 = /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/;
const PRIVATE_IPV6 = /^\[?(fe[89ab]|f[cd])[0-9a-f]*:/i;

/** Whether the address itself tells that the server is on the local network. */
export function isLocalHost(host: string): boolean {
  const name = host.trim();
  if (/^localhost$/i.test(name) || name === '') return false;
  if (name.includes(':')) return PRIVATE_IPV6.test(name);
  if (/^[\d.]+$/.test(name)) return PRIVATE_IPV4.test(name);
  return !name.includes('.') || LOCAL_SUFFIX.test(name);
}
