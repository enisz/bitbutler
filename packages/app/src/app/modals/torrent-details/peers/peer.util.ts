import { QbTorrentPeer } from '../../../models/torrent.model';
import { PEER_FLAG_DEFINITIONS, PeerFlagDefinition } from './flags-tooltip/flags-tooltip.const';

/** Tells the peers of a torrent apart. */
export function peerKey(peer: QbTorrentPeer): string {
  return `${peer.ip}:${peer.port}`;
}

/** The address as it is written, an IPv6 one in brackets. */
export function peerAddress(peer: QbTorrentPeer): string {
  return peer.ip.includes(':') ? `[${peer.ip}]:${peer.port}` : peerKey(peer);
}

/** The known flags of a peer; their label and description are translation keys. */
export function activePeerFlags(peer: QbTorrentPeer | null | undefined): PeerFlagDefinition[] {
  const active = new Set((peer?.flags ?? '').split(' ').filter(Boolean));
  return PEER_FLAG_DEFINITIONS.filter(({ flag }) => active.has(flag));
}
