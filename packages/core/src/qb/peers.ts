import type { QbAddPeersResult } from '@bitbutler/shared';
import { qbCall } from './client.js';
import { QbBridgeError } from './errors.js';

const PEER = /^(\d{1,3}(\.\d{1,3}){3}|\[[\da-f:.]+\]):\d{1,5}$/i;
const IP = /^(\d{1,3}(\.\d{1,3}){3}|[\da-f]*:[\da-f]*:[\da-f:.]*(%\w+)?)$/i;

const invalid = (message: string): QbBridgeError => new QbBridgeError('INVALID', message);

/** Tries to connect the torrent to the peers, given as `1.2.3.4:6881` or `[2001:db8::1]:6881`. */
export async function addPeers(
  serverId: string,
  hash: string,
  peers: string[],
): Promise<QbAddPeersResult> {
  const id = (hash ?? '').trim();
  if (!id) throw invalid('hash is required');
  const list = (peers ?? []).map((peer) => peer.trim()).filter(Boolean);
  if (list.length === 0) throw invalid('peers are required');
  const wrong = list.find((peer) => !PEER.test(peer));
  if (wrong) throw invalid(`Not an IP address with a port: ${wrong}`);

  const results = await qbCall<Record<string, QbAddPeersResult>>(serverId, {
    method: 'POST',
    path: '/api/v2/torrents/addPeers',
    form: { hashes: id, peers: list.join('|') },
  });
  // It answers by torrent, and leaves out one that it does not know.
  const [result] = Object.values(results ?? {});
  if (!result) throw new QbBridgeError('NOT_FOUND', 'The torrent is not on the server');
  return result;
}

/** Bans the addresses for every torrent of the server, until its settings are changed. */
export async function banPeers(serverId: string, ips: string[]): Promise<void> {
  const list = (ips ?? []).map((ip) => ip.trim()).filter(Boolean);
  if (list.length === 0) throw invalid('ips are required');
  const wrong = list.find((ip) => !IP.test(ip));
  if (wrong) throw invalid(`Not an IP address: ${wrong}`);
  await qbCall(serverId, {
    method: 'POST',
    path: '/api/v2/transfer/banPeers',
    // The server skips an address without a port, but bans the IP on every port.
    form: { peers: list.map((ip) => (ip.includes(':') ? `[${ip}]:1` : `${ip}:1`)).join('|') },
  });
}
