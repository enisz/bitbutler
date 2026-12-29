import type { QbWebSeed, QbWebSeedList } from '@bitbutler/shared';
import { qbCall } from './client.js';
import { QbBridgeError } from './errors.js';
import { getWebapiVersion } from './server-info.js';
import { webSeedUrl } from './web-seed-url.js';
import { isWebapiAtLeast } from './webapi-version.js';

/** qBittorrent 5.1.0 */
const EDIT_MIN_WEBAPI = [2, 11, 4];

const invalid = (message: string): QbBridgeError => new QbBridgeError('INVALID', message);

function requireHash(hash: string): string {
  const h = (hash ?? '').trim();
  if (!h) throw invalid('hash is required');
  return h;
}

/** The server decodes every address once more after the form, so each is encoded on its own too. */
function formUrl(url: string): string {
  const clean = webSeedUrl(url);
  if (!clean) throw invalid(`Not an http, https or ftp address: ${url}`);
  return encodeURIComponent(clean);
}

function formUrls(urls: string[]): string {
  const clean = [...new Set((urls ?? []).map(formUrl))];
  if (clean.length === 0) throw invalid('urls are required');
  return clean.join('|');
}

const post = async (
  serverId: string,
  endpoint: string,
  form: Record<string, string>,
): Promise<void> => {
  await qbCall(serverId, { method: 'POST', path: `/api/v2/torrents/${endpoint}`, form });
};

export async function webseeds(serverId: string, hash: string): Promise<QbWebSeedList> {
  const seeds = await qbCall<QbWebSeed[]>(serverId, {
    method: 'GET',
    path: '/api/v2/torrents/webseeds',
    query: { hash: requireHash(hash) },
  });
  return { seeds, editable: isWebapiAtLeast(getWebapiVersion(serverId), EDIT_MIN_WEBAPI) };
}

export async function addWebSeeds(serverId: string, hash: string, urls: string[]): Promise<void> {
  await post(serverId, 'addWebSeeds', { hash: requireHash(hash), urls: formUrls(urls) });
}

export async function editWebSeed(
  serverId: string,
  hash: string,
  from: string,
  to: string,
): Promise<void> {
  await post(serverId, 'editWebSeed', {
    hash: requireHash(hash),
    origUrl: formUrl(from),
    newUrl: formUrl(to),
  });
}

export async function removeWebSeeds(
  serverId: string,
  hash: string,
  urls: string[],
): Promise<void> {
  await post(serverId, 'removeWebSeeds', { hash: requireHash(hash), urls: formUrls(urls) });
}
