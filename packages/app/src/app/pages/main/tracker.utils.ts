import { Torrent } from '../../models/torrent.model';

export function getTrackers(t: Torrent): string[] {
  return (t.tracker ?? '').split('\n').filter(Boolean);
}

const MAX_CACHED_HOSTS = 50_000;
const hosts = new Map<string, string>();

/** The host of a tracker, "(none)" without one. Called for every torrent at every poll. */
export function normalizeTracker(raw?: string | null): string {
  const s = (raw ?? '').trim();
  if (!s) return '(none)';
  let host = hosts.get(s);
  if (host === undefined) {
    host = parseHost(s);
    if (hosts.size >= MAX_CACHED_HOSTS) hosts.clear();
    hosts.set(s, host);
  }
  return host;
}

function parseHost(s: string): string {
  try {
    const u = new URL(s);
    return u.host || u.hostname || s;
  } catch {
    return s;
  }
}
