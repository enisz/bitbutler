import type { TorrentDraft } from '@bitbutler/shared';
import { describe, expect, it, vi } from 'vitest';
import { toBase64 } from './base64.js';
import { createOpenedItems, linksIn } from './opened-items.js';
import { TORRENT_BYTES, createFakeOpenedItems } from './testing/fake-opened-items.js';

const MAGNET = 'magnet:?xt=urn:btih:c12fe1c06bba254a9dc9f519b335aa7c1367a88a&dn=Movie+(2020)';

describe('linksIn', () => {
  it.each([
    ['a magnet link', MAGNET, [MAGNET]],
    ['a link inside a sentence', `Look: ${MAGNET} is good`, [MAGNET]],
    [
      'a web address before a full stop',
      'See https://x.org/a.torrent.',
      ['https://x.org/a.torrent'],
    ],
    ['two lines', `${MAGNET}\nhttp://x.org/b`, [MAGNET, 'http://x.org/b']],
    ['the same link twice', `${MAGNET} ${MAGNET}`, [MAGNET]],
    ['upper case', 'MAGNET:?xt=1', ['MAGNET:?xt=1']],
    ['no link', 'hello', []],
  ])('%s', (_name, text, links) => expect(linksIn(text)).toEqual(links));
});

function setup() {
  const plugin = createFakeOpenedItems();
  const items = createOpenedItems(plugin);
  const drafts: TorrentDraft[] = [];
  const links: string[] = [];
  items.window.onTorrentDrafts((received) => drafts.push(...received));
  items.window.onOpenLinks((received) => links.push(...received));
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { plugin, items, drafts, links, settle };
}

const FILE = { name: 'á.torrent', data: toBase64(TORRENT_BYTES) };

describe('createOpenedItems', () => {
  it('leaves everything with the phone until it is enabled', async () => {
    const { plugin, items, links, settle } = setup();
    plugin.open({ texts: [MAGNET] });
    await settle();
    expect(plugin.take).not.toHaveBeenCalled();

    expect(await items.window.setOpenFilesEnabled(true)).toEqual({ enabled: true });
    await settle();
    expect(links).toEqual([MAGNET]);
  });

  it('takes what arrives while enabled, and nothing after that', async () => {
    const { plugin, items, links, settle } = setup();
    await items.window.setOpenFilesEnabled(true);
    plugin.open({ texts: ['http://x.org/a'] });
    plugin.open({ texts: ['http://x.org/b'] });
    await settle();
    expect(links).toEqual(['http://x.org/a', 'http://x.org/b']);

    await items.window.setOpenFilesEnabled(false);
    plugin.open({ texts: ['http://x.org/c'] });
    await settle();
    expect(links).toHaveLength(2);
  });

  it('turns a file into a draft and keeps its content', async () => {
    const { plugin, items, drafts, settle } = setup();
    plugin.open({ files: [FILE] });
    await items.window.setOpenFilesEnabled(true);
    await settle();

    expect(drafts).toMatchObject([{ originalName: 'á.torrent', torrent: { name: 'a.txt' } }]);
    const path = drafts[0].originalPath ?? '';
    expect(path).toMatch(/^opened\/[0-9a-f-]{36}\/á\.torrent$/);
    expect(items.read(path)).toEqual(TORRENT_BYTES);
    expect(items.forget(path)).toBe(true);
    expect(items.read(path)).toBeUndefined();
    expect(items.forget(path)).toBe(false);
  });

  it('reports what cannot be added', async () => {
    const { plugin, items, drafts, links, settle } = setup();
    plugin.open({
      files: [
        { name: 'big.torrent', error: 'Too large.' },
        { name: 'b.torrent', data: 'eHg=' },
      ],
      texts: ['hello'],
    });
    await items.window.setOpenFilesEnabled(true);
    await settle();
    expect(drafts.map((d) => [d.originalName, !!d.error, d.error?.code])).toEqual([
      ['big.torrent', true, 'READ_FAILED'],
      ['b.torrent', true, expect.any(String)],
      [undefined, true, 'NO_LINK'],
    ]);
    expect(drafts[0].error?.message).toBe('Too large.');
    expect(links).toEqual([]);
  });

  it('survives a failing plugin', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { plugin, items, links, settle } = setup();
    plugin.take.mockRejectedValueOnce(new Error('no'));
    await items.window.setOpenFilesEnabled(true);
    plugin.open({ texts: [MAGNET] });
    await settle();
    expect(error).toHaveBeenCalledOnce();
    expect(links).toEqual([MAGNET]);
  });

  it('does not keep the sign-in waiting for a file that is slow to arrive', async () => {
    const { plugin, items } = setup();
    plugin.take.mockReturnValueOnce(new Promise(() => undefined));
    expect(await items.window.setOpenFilesEnabled(true)).toEqual({ enabled: true });
  });
});
