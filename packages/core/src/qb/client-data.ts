import type { QbClientData } from '@bitbutler/shared';
import { qbCall } from './client.js';
import { QbBridgeError } from './errors.js';

/** qBittorrent accepts 10 MB in one request, and the form encoding makes the text longer. */
const BATCH_CHARS = 200_000;

async function post<T>(
  serverId: string,
  action: 'load' | 'store',
  form: Record<string, string>,
): Promise<T> {
  try {
    return await qbCall<T>(serverId, {
      method: 'POST',
      path: `/api/v2/clientdata/${action}`,
      form,
    });
  } catch (err) {
    // Older than qBittorrent 5.2.
    if (err instanceof QbBridgeError && err.code === 'NOT_FOUND') {
      throw new QbBridgeError('UNSUPPORTED', 'This server does not store data for its clients.');
    }
    throw err;
  }
}

/** What the clients of the server stored on it; `keys` limits it to those, missing ones left out. */
export async function load(serverId: string, keys?: string[]): Promise<QbClientData> {
  const form: Record<string, string> = keys ? { keys: JSON.stringify(keys) } : {};
  const data = await post<QbClientData | null>(serverId, 'load', form);
  return typeof data === 'object' && data !== null ? data : {};
}

/** Stores the values by key, and deletes those that are null. The other keys stay. */
export async function store(serverId: string, changes: QbClientData): Promise<void> {
  // First what goes away: the rest may only fit after that.
  const entries = Object.entries(changes).sort(
    ([, a], [, b]) => Number(b === null) - Number(a === null),
  );
  let batch: QbClientData = {};
  let size = 0;
  const flush = async (): Promise<void> => {
    if (size === 0) return;
    await post(serverId, 'store', { data: JSON.stringify(batch) });
    batch = {};
    size = 0;
  };
  for (const [key, value] of entries) {
    const length = key.length + JSON.stringify(value).length;
    if (size + length > BATCH_CHARS) await flush();
    batch[key] = value;
    size += length;
  }
  await flush();
}
