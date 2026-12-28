import {
  downloadLimit,
  setDownloadLimit,
  setUploadLimit,
  speedLimitsMode,
  uploadLimit,
} from '@bitbutler/core/qb/transfer.js';
import type { QbServerState } from '@bitbutler/shared';
import db from '../db.js';

export type LimitKind = 'upload' | 'download';

/** The global limits in use, in bytes/s (0 = no limit). `alternative`: the alternative set is. */
export interface GlobalLimits {
  alternative: boolean;
  upload: number;
  download: number;
}

/** Restoring was refused: the limits are no longer what the menu was built from. */
export class LimitChangedError extends Error {
  constructor() {
    super('The limit has changed on the server.');
    this.name = 'LimitChangedError';
  }
}

type RemovedLimits = Partial<Record<string, number>>;

const stmtGetRemoved = db.prepare<[string], { removed_limits: string | null }>(
  `SELECT removed_limits FROM servers WHERE id = ?`,
);
const stmtSetRemoved = db.prepare<[string, string]>(
  `UPDATE servers SET removed_limits = ? WHERE id = ?`,
);

const limitsByServer = new Map<string, GlobalLimits>();
let onChange: () => void = () => undefined;

export function onGlobalLimitsChange(listener: () => void): void {
  onChange = listener;
}

/** The last known limits, or null before the first poll. */
export function getGlobalLimits(serverId: string): GlobalLimits | null {
  return limitsByServer.get(serverId) ?? null;
}

function setKnown(serverId: string, next: GlobalLimits): void {
  const known = limitsByServer.get(serverId);
  limitsByServer.set(serverId, next);
  if (
    known?.alternative !== next.alternative ||
    known.upload !== next.upload ||
    known.download !== next.download
  ) {
    onChange();
  }
}

/** Takes the limits out of a maindata chunk, which holds only the fields that changed. */
export function observeServerState(serverId: string, state?: Partial<QbServerState>): void {
  if (!state) return;
  const known = limitsByServer.get(serverId);
  const alternative = state.use_alt_speed_limits ?? known?.alternative;
  const upload = state.up_rate_limit ?? known?.upload;
  const download = state.dl_rate_limit ?? known?.download;
  if (alternative === undefined || upload === undefined || download === undefined) return;
  setKnown(serverId, { alternative, upload, download });
}

export async function refreshGlobalLimits(serverId: string): Promise<GlobalLimits> {
  const [alternative, upload, download] = await Promise.all([
    speedLimitsMode(serverId),
    uploadLimit(serverId),
    downloadLimit(serverId),
  ]);
  const limits = { alternative, upload: Number(upload), download: Number(download) };
  setKnown(serverId, limits);
  return limits;
}

const removedKey = (kind: LimitKind, alternative: boolean): string =>
  alternative ? `alternative-${kind}` : kind;

function readRemoved(serverId: string): RemovedLimits {
  try {
    const json = stmtGetRemoved.get(serverId)?.removed_limits;
    return json ? (JSON.parse(json) as RemovedLimits) : {};
  } catch {
    return {};
  }
}

/** The value a removed limit had, or null when none is remembered. */
export function getRemovedLimit(
  serverId: string,
  kind: LimitKind,
  alternative: boolean,
): number | null {
  const value = readRemoved(serverId)[removedKey(kind, alternative)];
  return typeof value === 'number' && value > 0 ? value : null;
}

async function applyLimit(serverId: string, kind: LimitKind, value: number): Promise<void> {
  await (kind === 'upload' ? setUploadLimit : setDownloadLimit)(serverId, value);
}

/** Removes the limit in use and remembers its value. Resolves to the limits before the change. */
export async function removeGlobalLimit(serverId: string, kind: LimitKind): Promise<GlobalLimits> {
  const limits = await refreshGlobalLimits(serverId);
  if (limits[kind] > 0) {
    const removed = readRemoved(serverId);
    removed[removedKey(kind, limits.alternative)] = limits[kind];
    stmtSetRemoved.run(JSON.stringify(removed), serverId);
  }
  await applyLimit(serverId, kind, 0);
  setKnown(serverId, { ...limits, [kind]: 0 });
  return limits;
}

/**
 * Puts a removed limit back. `alternative` is the set the menu offered it for: when the server has
 * switched sets or got a new limit since, nothing is changed and LimitChangedError is thrown.
 */
export async function restoreGlobalLimit(
  serverId: string,
  kind: LimitKind,
  alternative: boolean,
): Promise<void> {
  const limits = await refreshGlobalLimits(serverId);
  const value = getRemovedLimit(serverId, kind, alternative);
  if (limits.alternative !== alternative || limits[kind] > 0 || value === null) {
    throw new LimitChangedError();
  }
  await applyLimit(serverId, kind, value);
  const removed = readRemoved(serverId);
  delete removed[removedKey(kind, alternative)];
  stmtSetRemoved.run(JSON.stringify(removed), serverId);
  setKnown(serverId, { ...limits, [kind]: value });
}
