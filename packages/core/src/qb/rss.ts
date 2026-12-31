import type { QbRssItems, QbRssRule } from '@bitbutler/shared';
import { qbCall } from './client.js';
import { QbBridgeError } from './errors.js';

const ADDRESS = /^https?:\/\/[^/?#\s]\S*$/i;

function required(value: string, what: string): string {
  if (!value?.trim()) throw new QbBridgeError('INVALID', `${what} is required`);
  return value;
}

const get = <T>(serverId: string, endpoint: string, query?: Record<string, string>): Promise<T> =>
  qbCall<T>(serverId, { method: 'GET', path: `/api/v2/rss/${endpoint}`, ...(query && { query }) });

const post = async (
  serverId: string,
  endpoint: string,
  form: Record<string, string>,
): Promise<void> => {
  await qbCall(serverId, { method: 'POST', path: `/api/v2/rss/${endpoint}`, form });
};

/** The feeds with their articles. */
export const items = (serverId: string): Promise<QbRssItems> =>
  get(serverId, 'items', { withData: 'true' });

/** Without a name the feed is called by its address. */
export async function addFeed(serverId: string, url: string, name = ''): Promise<void> {
  const address = (url ?? '').trim();
  if (!ADDRESS.test(address)) {
    throw new QbBridgeError('INVALID', `Not an http or https address: ${url}`);
  }
  await post(serverId, 'addFeed', { url: address, path: name.trim() });
}

export const removeItem = async (serverId: string, path: string): Promise<void> =>
  post(serverId, 'removeItem', { path: required(path, 'path') });

export const moveItem = async (serverId: string, from: string, to: string): Promise<void> =>
  post(serverId, 'moveItem', { itemPath: required(from, 'path'), destPath: required(to, 'path') });

export const refreshItem = async (serverId: string, path: string): Promise<void> =>
  post(serverId, 'refreshItem', { itemPath: required(path, 'path') });

/** Without an article the whole feed is marked. */
export const markAsRead = async (
  serverId: string,
  path: string,
  articleId?: string,
): Promise<void> =>
  post(serverId, 'markAsRead', {
    itemPath: required(path, 'path'),
    ...(articleId ? { articleId } : {}),
  });

export const rules = (serverId: string): Promise<Record<string, QbRssRule>> =>
  get(serverId, 'rules');

/** Adds the rule or replaces the one with this name. */
export const setRule = async (serverId: string, name: string, rule: QbRssRule): Promise<void> =>
  post(serverId, 'setRule', { ruleName: required(name, 'name'), ruleDef: JSON.stringify(rule) });

export const renameRule = async (serverId: string, from: string, to: string): Promise<void> =>
  post(serverId, 'renameRule', {
    ruleName: required(from, 'name'),
    newRuleName: required(to, 'name'),
  });

export const removeRule = async (serverId: string, name: string): Promise<void> =>
  post(serverId, 'removeRule', { ruleName: required(name, 'name') });
