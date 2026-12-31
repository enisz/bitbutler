import { qbCall } from './client.js';
import { QbBridgeError } from './errors.js';

const ADDRESS = /^(https?|udp|wss?):\/\/[^/?#\s]\S*$/i;

const invalid = (message: string): QbBridgeError => new QbBridgeError('INVALID', message);

function requireHash(hash: string): string {
  const h = (hash ?? '').trim();
  if (!h) throw invalid('hash is required');
  return h;
}

function requireAddress(url: string): string {
  const clean = (url ?? '').trim();
  if (!ADDRESS.test(clean)) throw invalid(`Not an http, https, udp, ws or wss address: ${url}`);
  return clean;
}

const post = async (
  serverId: string,
  endpoint: string,
  form: Record<string, string>,
): Promise<void> => {
  await qbCall(serverId, { method: 'POST', path: `/api/v2/torrents/${endpoint}`, form });
};

/** The first address goes to the first tier; an empty one moves those after it to the next tier. */
export async function addTrackers(serverId: string, hash: string, urls: string[]): Promise<void> {
  const lines = (urls ?? []).map((url) => (url.trim() ? requireAddress(url) : ''));
  if (!lines.some(Boolean)) throw invalid('urls are required');
  await post(serverId, 'addTrackers', { hash: requireHash(hash), urls: lines.join('\n') });
}

export async function editTracker(
  serverId: string,
  hash: string,
  from: string,
  to: string,
): Promise<void> {
  if (!from) throw invalid('the address to change is required');
  await post(serverId, 'editTracker', {
    hash: requireHash(hash),
    // Newer servers call it `url`; each ignores the name it does not know.
    origUrl: from,
    url: from,
    newUrl: requireAddress(to),
  });
}

/**
 * qBittorrent 5.0.4 began to decode each address once more, without a new WebAPI version. So both
 * forms are sent: the server ignores the one that is not in its list.
 */
export async function removeTrackers(
  serverId: string,
  hash: string,
  urls: string[],
): Promise<void> {
  const forms = new Set((urls ?? []).filter(Boolean).flatMap((u) => [u, encodeURIComponent(u)]));
  if (forms.size === 0) throw invalid('urls are required');
  await post(serverId, 'removeTrackers', { hash: requireHash(hash), urls: [...forms].join('|') });
}
