import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as rss from './rss.js';

const mockQbCall = vi.fn();

vi.mock('./client.js', () => ({
  qbCall: (...args: unknown[]) => mockQbCall(...args),
}));

const posted = (endpoint: string, form: Record<string, string>) =>
  expect(mockQbCall).toHaveBeenCalledWith('s', {
    method: 'POST',
    path: `/api/v2/rss/${endpoint}`,
    form,
  });

describe('rss', () => {
  beforeEach(() => {
    mockQbCall.mockReset();
    mockQbCall.mockResolvedValue(undefined);
  });

  it('asks for the feeds with their articles', async () => {
    mockQbCall.mockResolvedValue({ a: { uid: '1', url: 'http://a.example/' } });
    expect(await rss.items('s')).toEqual({ a: { uid: '1', url: 'http://a.example/' } });
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'GET',
      path: '/api/v2/rss/items',
      query: { withData: 'true' },
    });
  });

  it('adds a feed, with or without a name', async () => {
    await rss.addFeed('s', ' https://a.example/rss ', ' A ');
    posted('addFeed', { url: 'https://a.example/rss', path: 'A' });
    await rss.addFeed('s', 'https://a.example/rss');
    posted('addFeed', { url: 'https://a.example/rss', path: '' });
  });

  it.each(['', 'a.example', 'ftp://a.example/', 'file:///etc/passwd'])(
    'refuses "%s" as the address of a feed',
    async (url) => {
      await expect(rss.addFeed('s', url)).rejects.toMatchObject({ code: 'INVALID' });
      expect(mockQbCall).not.toHaveBeenCalled();
    },
  );

  it('marks one article or the whole feed', async () => {
    await rss.markAsRead('s', 'A', 'id-1');
    posted('markAsRead', { itemPath: 'A', articleId: 'id-1' });
    await rss.markAsRead('s', 'A');
    posted('markAsRead', { itemPath: 'A' });
  });

  it('moves, refreshes and removes a feed', async () => {
    await rss.moveItem('s', 'A', 'B');
    posted('moveItem', { itemPath: 'A', destPath: 'B' });
    await rss.refreshItem('s', 'B');
    posted('refreshItem', { itemPath: 'B' });
    await rss.removeItem('s', 'B');
    posted('removeItem', { path: 'B' });
  });

  it('saves a rule with every field it was given', async () => {
    const rule = { mustContain: 'x', priority: 3, torrentParams: { tags: ['a'] } };
    await rss.setRule('s', 'R', rule);
    posted('setRule', { ruleName: 'R', ruleDef: JSON.stringify(rule) });
    await rss.renameRule('s', 'R', 'Q');
    posted('renameRule', { ruleName: 'R', newRuleName: 'Q' });
    await rss.removeRule('s', 'Q');
    posted('removeRule', { ruleName: 'Q' });
  });

  // An empty path is the root folder on the server: removing it must never be asked for.
  it('needs a path and a name', async () => {
    await expect(rss.removeItem('s', '')).rejects.toMatchObject({ code: 'INVALID' });
    await expect(rss.markAsRead('s', ' ')).rejects.toMatchObject({ code: 'INVALID' });
    await expect(rss.setRule('s', '', {})).rejects.toMatchObject({ code: 'INVALID' });
    expect(mockQbCall).not.toHaveBeenCalled();
  });
});
