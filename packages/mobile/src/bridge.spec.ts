import { getCorePlatform } from '@bitbutler/core/platform.js';
import { resetPoller } from '@bitbutler/core/qb/poller.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import {
  type BitButlerAPI,
  QB_METHODS,
  type QbPollEvent,
  type TorrentAddJob,
  type TorrentAddJobPayload,
  type TorrentDraft,
} from '@bitbutler/shared';
import type { HttpOptions } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toBase64 } from './base64.js';
import { buildBridge } from './bridge.js';
import { TORRENT_BYTES } from './testing/fake-opened-items.js';
import { createFakePlugins } from './testing/fake-plugins.js';
import type { ServerReply } from './testing/native-http.js';

const JSON_TYPE: [string, string][] = [['content-type', 'application/json']];
const TORRENT = { hash: 'abc', name: 'Linux ő' };

/** A small qBittorrent: answers only with the cookie of the last login. */
function createQbittorrent() {
  const qb = {
    sid: 'none',
    logins: 0,
    requests: [] as string[],
    handle(options: HttpOptions): ServerReply {
      const path = new URL(options.url).pathname.replace('/api/v2/', '');
      qb.requests.push(path);
      if (path === 'auth/login') {
        const form = new URLSearchParams(options.data as string);
        if (form.get('password') !== 'secret') return { status: 401, body: 'Unauthorized' };
        qb.sid = `sid${++qb.logins}`;
        return {
          status: 200,
          headers: [
            ['Content-Type', 'text/plain'],
            ['Set-Cookie', `SID=${qb.sid}; HttpOnly; path=/`],
          ],
          body: 'Ok.',
        };
      }
      if (options.headers?.['Cookie'] !== `SID=${qb.sid}`)
        return { status: 403, body: 'Forbidden' };
      if (path === 'app/version') return { status: 200, body: 'v5.1.0' };
      if (path === 'app/webapiVersion') return { status: 200, body: '2.11.4' };
      if (path === 'torrents/info') {
        return { status: 200, headers: JSON_TYPE, body: JSON.stringify([TORRENT]) };
      }
      if (path === 'sync/maindata') {
        const maindata = { rid: 1, full_update: true, torrents: { abc: TORRENT } };
        return { status: 200, headers: JSON_TYPE, body: JSON.stringify(maindata) };
      }
      if (path === 'torrents/add') return { status: 200, body: 'Ok.' };
      return { status: 404, body: 'Not Found' };
    },
  };
  return qb;
}

async function setup(password = 'secret') {
  const qb = createQbittorrent();
  const plugins = createFakePlugins((options) => qb.handle(options));
  const bridge = await buildBridge(plugins);
  const { id } = await bridge.server.add({
    name: 'NAS',
    host: 'nas',
    protocol: 'http',
    port: 8080,
    username: 'admin',
    password,
  });
  return { qb, plugins, bridge, id };
}

function addPayload(serverId: string): TorrentAddJobPayload {
  return {
    serverId,
    add: { torrents: [{ name: 'á.torrent', bytes: [1, 2, 3] }], options: {} },
    displayName: 'á',
  } as unknown as TorrentAddJobPayload;
}

describe('buildBridge', () => {
  afterEach(() => {
    resetPoller();
    getCookieJar().clear();
    vi.restoreAllMocks();
  });

  it('has every qBittorrent method', async () => {
    const { bridge } = await setup();
    const groups = bridge.qb as unknown as Record<string, Record<string, unknown>>;
    for (const name of QB_METHODS) {
      const [group, method] = name.split('.');
      expect(groups[group][method], name).toBeTypeOf('function');
    }
  });

  it('logs in and lists torrents', async () => {
    const { bridge, id } = await setup();
    expect(await bridge.qb.auth.login(id)).toEqual({ ok: true, data: { loggedIn: true } });
    expect(await bridge.qb.auth.hasCookie(id)).toEqual({ ok: true, data: true });
    expect(await bridge.server.getById({ id })).toMatchObject({ qb_version: 'v5.1.0' });
    const info = await bridge.qb.torrents.info(id, 'abc');
    expect(info).toMatchObject({ ok: true });
    expect(JSON.stringify(info)).toContain('Linux ő');
  });

  it('adds a file that another app opened, and drops it when asked to', async () => {
    const { bridge, id, plugins } = await setup();
    await bridge.qb.auth.login(id);
    const drafts: TorrentDraft[] = [];
    bridge.window.onTorrentDrafts((received) => drafts.push(...received));
    plugins.opened.open({ files: [{ name: 'a.torrent', data: toBase64(TORRENT_BYTES) }] });
    await bridge.window.setOpenFilesEnabled(true);
    await vi.waitFor(() => expect(drafts).toHaveLength(1));

    const path = drafts[0].originalPath ?? '';
    const jobs: TorrentAddJob[] = [];
    bridge.torrentQueue.onUpdate((job) => jobs.push(job));
    await bridge.torrentQueue.enqueue({
      serverId: id,
      add: { torrents: [{ name: 'a.torrent', path }], options: {} },
      displayName: 'a',
    } as unknown as TorrentAddJobPayload);
    await vi.waitFor(() => expect(jobs.at(-1)?.status).toBe('done'));

    expect(await bridge.torrent.deleteFile({ path })).toEqual({ ok: true });
    expect(await bridge.torrent.deleteFile({ path })).toMatchObject({ ok: false });
  });

  it('asks for the local network when it signs in, not when it polls', async () => {
    const { bridge, id, plugins } = await setup();
    expect(plugins.localNetwork.request).not.toHaveBeenCalled();
    await bridge.qb.auth.login(id);
    await bridge.qb.torrents.info(id);
    expect(plugins.localNetwork.request).toHaveBeenCalledOnce();
  });

  it('rests while the app is in the background', async () => {
    const { bridge, id, plugins, qb } = await setup();
    await bridge.qb.auth.login(id);
    plugins.app.fire('appStateChange', { isActive: false });
    await bridge.qb.poll.start(id, true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(qb.requests).not.toContain('sync/maindata');

    plugins.app.fire('appStateChange', { isActive: true });
    await vi.waitFor(() => expect(qb.requests).toContain('sync/maindata'));
  });

  it('maps failures', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { bridge, id, qb } = await setup('wrong');
    expect(await bridge.qb.auth.login(id)).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
    qb.handle = () => {
      throw Object.assign(new Error('Failed to connect'), { code: 'ConnectException' });
    };
    expect(await bridge.qb.auth.login(id)).toMatchObject({ ok: false, code: 'UNREACHABLE' });
  });

  it('logs in again when the session expired', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { bridge, id, qb } = await setup();
    await bridge.qb.auth.login(id);
    qb.sid = 'expired';
    expect(await bridge.qb.torrents.info(id, 'abc')).toMatchObject({ ok: true });
    expect(qb.logins).toBe(2);
  });

  it('polls', async () => {
    const { bridge, id } = await setup();
    await bridge.qb.auth.login(id);
    const events: QbPollEvent[] = [];
    bridge.qbPoll.onEvent((event) => events.push(event));
    await bridge.qb.poll.configure({ pollMs: 2000, paused: false });
    await bridge.qb.poll.start(id, true);
    await vi.waitFor(() => expect(JSON.stringify(events)).toContain('Linux ő'));
  });

  it('reports every step of an added torrent in its own object', async () => {
    const { bridge, id, qb } = await setup();
    await bridge.qb.auth.login(id);
    const jobs: TorrentAddJob[] = [];
    bridge.torrentQueue.onUpdate((job) => jobs.push(job));
    await bridge.torrentQueue.enqueue(addPayload(id));
    await vi.waitFor(() => expect(jobs.at(-1)?.status).toBe('done'));
    expect(jobs.slice(0, 2).map((job) => job.status)).toEqual(['pending', 'adding']);
    expect(new Set(jobs).size).toBe(jobs.length);
    expect(qb.requests).toContain('torrents/add');
  });

  it('shares no object with the core', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { bridge, id } = await setup();
    // Not signed in, so the job fails and stays in the queue.
    const payload = addPayload(id);
    const { jobId } = await bridge.torrentQueue.enqueue(payload);
    payload.displayName = 'changed';
    const find = async () => (await bridge.torrentQueue.list()).find((job) => job.id === jobId)!;
    await vi.waitFor(async () => expect((await find()).status).toBe('error'));
    (await find()).status = 'done';
    expect(await find()).toMatchObject({ status: 'error', payload: { displayName: 'á' } });
    await bridge.torrentQueue.dismiss(jobId);
    expect(await find()).toBeUndefined();

    (await bridge.server.getById({ id }))!.host = 'changed';
    expect((await bridge.server.getById({ id }))?.host).toBe('nas');
  });

  it('opens web links only', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { bridge, plugins } = await setup();
    await bridge.electron.openExternalUrl('https://example.com/a');
    expect(plugins.browser.open).toHaveBeenCalledExactlyOnceWith({ url: 'https://example.com/a' });
    for (const url of ['intent://x', 'javascript:alert(1)', 'nonsense']) {
      await bridge.electron.openExternalUrl(url);
    }
    expect(plugins.browser.open).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(3);
  });

  it('answers what a phone does not have', async () => {
    const { bridge, plugins } = await setup();
    expect(bridge.appPlatform).toBe('mobile' satisfies BitButlerAPI['appPlatform']);
    expect(await bridge.electron.getPlatform()).toBe('android');
    expect(await bridge.updater.getCapability()).toEqual({ mode: 'none', installKind: 'unknown' });
    expect(await bridge.notification.show({ title: 'x' })).toEqual({ ok: true, shown: false });
    expect(await bridge.window.setOpenFilesEnabled(true)).toEqual({ enabled: true });
    expect(await bridge.window.drainOpenFiles()).toEqual([]);
    expect(bridge.menu.onClick(() => undefined)()).toBeUndefined();
    await expect(bridge.export.readBbe({ path: 'x' })).rejects.toThrow(
      'Not available on this platform.',
    );
    bridge.electron.quit();
    expect(plugins.app.exitApp).toHaveBeenCalled();
  });

  it('reads and deletes files for the core', async () => {
    const { plugins } = await setup();
    const { files } = getCorePlatform();
    plugins.files.content.set('/a', toBase64(Uint8Array.of(1, 255)));
    expect(await files.read('/a')).toEqual(Uint8Array.of(1, 255));
    await files.delete('/a');
    await expect(files.read('/a')).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(files.delete('/a')).rejects.toMatchObject({ code: 'ENOENT' });
    plugins.files.readFile.mockRejectedValueOnce(new Error('denied'));
    await expect(files.read('/a')).rejects.toThrow('denied');
  });
});
