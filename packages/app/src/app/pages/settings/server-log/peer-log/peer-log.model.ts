import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faBan, faUserSlash } from '@fortawesome/free-solid-svg-icons';
import { QbLogPeerEntry } from '../../../../models/qbittorrent.model';

export type PeerEventId = 'blocked' | 'banned';

export interface PeerEvent {
  id: PeerEventId;
  /** The level of the general log whose color it has. */
  level: 'warning' | 'critical';
  labelKey: string;
  icon: IconDefinition;
}

const TEXT = 'pages.settings.tab.server-log.peers.event';

export const PEER_EVENTS: readonly PeerEvent[] = [
  { id: 'blocked', level: 'warning', labelKey: `${TEXT}.blocked`, icon: faBan },
  { id: 'banned', level: 'critical', labelKey: `${TEXT}.banned`, icon: faUserSlash },
];

/** A connection refused by a rule is blocked; a peer that misbehaved is banned, without a reason. */
export function peerEvent({ blocked }: Pick<QbLogPeerEntry, 'blocked'>): PeerEvent {
  return PEER_EVENTS[blocked ? 0 : 1];
}

export function filterPeers(
  entries: QbLogPeerEntry[],
  events: ReadonlySet<PeerEventId>,
  text: string,
): QbLogPeerEntry[] {
  const needle = text.trim().toLowerCase();
  if (!needle && events.size === PEER_EVENTS.length) return entries;
  return entries.filter(
    (entry) =>
      events.has(peerEvent(entry).id) &&
      [entry.ip, entry.reason].some((value) => value?.toLowerCase().includes(needle)),
  );
}
