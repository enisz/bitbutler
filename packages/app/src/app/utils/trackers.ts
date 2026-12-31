import type { QbTorrentTracker } from '../models/qbittorrent.model';

/** qBittorrent lists DHT, PeX and LSD among the trackers as "** [DHT] **". */
const SOURCE_PATTERN = /^\*\*\s*\[(.+?)\]\s*\*\*$/;

/** The name of DHT, PeX or LSD, or null for a real tracker. */
export const trackerSource = (url: string): string | null => SOURCE_PATTERN.exec(url)?.[1] ?? null;

/** Whether a text is an address that qBittorrent can use as a tracker. */
export function isTrackerAddress(text: string): boolean {
  return /^(https?|udp|wss?):\/\/[^/?#\s]\S*$/i.test(text) && URL.canParse(text);
}

/** The host of a tracker, or the whole address when it does not parse. */
export function trackerHost(url: string): string {
  return (URL.canParse(url) && new URL(url).hostname.toLowerCase()) || url;
}

/** Equal for two spellings of one address. `URL` leaves the case of the host for udp. */
function trackerKey(url: string): string {
  if (!URL.canParse(url)) return url;
  const { protocol, host, pathname, search } = new URL(url);
  return `${protocol}//${host.toLowerCase()}${pathname || '/'}${search}`;
}

/** The addresses that are not in `known`, each once. */
export function newTrackers(known: readonly string[], offered: readonly string[]): string[] {
  const seen = new Set(known.map(trackerKey));
  return offered.filter((url) => {
    const key = trackerKey(url);
    if (!isTrackerAddress(url) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface TrackerChanges {
  replace: { from: string; to: string }[];
  add: string[];
}

/**
 * What the trackers of a .torrent file change on the torrent. In a private torrent another address
 * of the same host is the old one with a new passkey, so it replaces that.
 */
export function trackerChanges(
  known: readonly string[],
  offered: readonly string[],
  isPrivate: boolean,
): TrackerChanges {
  const changes: TrackerChanges = { replace: [], add: [] };
  const outdated = isPrivate ? newTrackers(offered, known) : [];
  for (const to of newTrackers(known, offered)) {
    const index = outdated.findIndex((url) => trackerHost(url) === trackerHost(to));
    if (index === -1) changes.add.push(to);
    else changes.replace.push({ from: outdated.splice(index, 1)[0], to });
  }
  return changes;
}

/** `addTrackers` input that gives each address a tier of its own after the present ones. */
export function inNewTiers(
  urls: readonly string[],
  present: readonly Pick<QbTorrentTracker, 'tier'>[],
): string[] {
  const start = Math.max(-1, ...present.map((tracker) => tracker.tier)) + 1;
  return [...Array<string>(start).fill(''), ...urls.flatMap((url, i) => (i ? ['', url] : [url]))];
}

/** Hides what looks like a passkey, but for its end, by which two can be told apart. */
export function maskTracker(url: string): string {
  const [, origin, rest] = /^([^:]+:\/\/[^/?#]*)(.*)$/.exec(url) ?? [null, '', url];
  return origin + rest.replace(/[\w-]{16,}/g, (secret) => `••••${secret.slice(-4)}`);
}
