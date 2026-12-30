import { getCookieJar } from '@bitbutler/core/qb/session.js';
import type { NewServer } from '@bitbutler/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServers } from './servers.js';
import { MobileStore } from './store.js';
import { createFakePasswords, createFakePreferences } from './testing/fake-storage.js';

const NAS: NewServer = {
  name: 'NAS',
  host: 'nas',
  protocol: 'http',
  port: 8080,
  username: 'admin',
  password: 'secret',
};
const INFO = { exportAvailable: 1, webapiVersion: '2.11', qbVersion: 'v5.0' } as const;

async function setup() {
  const preferences = createFakePreferences();
  const passwords = createFakePasswords();
  const store = await MobileStore.open(preferences);
  return { preferences, passwords, store, ...createServers(store, passwords) };
}

describe('createServers', () => {
  afterEach(() => {
    getCookieJar().clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('lists the newest first, without a password', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1000 });
    const { api, preferences } = await setup();
    await api.add({ ...NAS, name: 'old' });
    vi.setSystemTime(2000);
    await api.add({ ...NAS, name: 'new' });
    const list = await api.list();
    expect(list.map((server) => server.name)).toEqual(['new', 'old']);
    expect(JSON.stringify(list)).not.toContain('secret');
    expect(preferences.content.get('database')).not.toContain('secret');
  });

  it('adds a server and stores its password apart', async () => {
    const { api, passwords } = await setup();
    const { id } = await api.add(NAS);
    expect(await api.getById({ id })).toEqual({
      id,
      name: 'NAS',
      host: 'nas',
      protocol: 'http',
      port: 8080,
      username: 'admin',
      auto_login: false,
      created_at: expect.any(String),
      has_password: true,
      export_available: null,
      webapi_version: null,
      qb_version: null,
    });
    expect([...passwords.content]).toEqual([[`password.${id}`, 'secret']]);
  });

  it('adds a server without a password', async () => {
    const { api, core, passwords } = await setup();
    const { id } = await api.add({ ...NAS, password: '' });
    expect((await api.getById({ id }))?.has_password).toBe(false);
    expect(passwords.content.size).toBe(0);
    expect(await core.getPassword(id)).toBe('');
  });

  it('keeps one automatic login', async () => {
    const { api } = await setup();
    const a = await api.add({ ...NAS, auto_login: true });
    const b = await api.add({ ...NAS, auto_login: true });
    const flag = async (id: string) => (await api.getById({ id }))?.auto_login;
    expect([await flag(a.id), await flag(b.id)]).toEqual([false, true]);
    await api.update({ id: a.id, changes: { auto_login: true } });
    expect([await flag(a.id), await flag(b.id)]).toEqual([true, false]);
  });

  it('rejects a used id but not a used host', async () => {
    const { api, passwords } = await setup();
    await api.add({ ...NAS, id: 'x' });
    await expect(api.add({ ...NAS, id: 'x', password: 'other' })).rejects.toThrow(
      'A server with the same id already exists.',
    );
    expect(passwords.content.get('password.x')).toBe('secret');
    await api.add({ ...NAS, port: 8081 });
    expect(await api.list()).toHaveLength(2);
  });

  it('adds nothing when the password cannot be written', async () => {
    const { api, passwords } = await setup();
    passwords.setItem.mockRejectedValueOnce(new Error('locked'));
    await expect(api.add(NAS)).rejects.toThrow('locked');
    expect(await api.list()).toEqual([]);
  });

  it('adds nothing when the database cannot be written', async () => {
    const { api, passwords, preferences } = await setup();
    preferences.set.mockRejectedValueOnce(new Error('full'));
    await expect(api.add(NAS)).rejects.toThrow('full');
    expect(await api.list()).toEqual([]);
    expect(passwords.content.size).toBe(0);
  });

  it('updates only the given fields', async () => {
    const { api, core } = await setup();
    const { id } = await api.add(NAS);
    core.setConnectionInfo(id, INFO);
    expect(await api.update({ id, changes: { name: 'Box' } })).toEqual({ updated: true });
    expect(await api.getById({ id })).toMatchObject({
      name: 'Box',
      host: 'nas',
      username: 'admin',
      has_password: true,
      webapi_version: '2.11',
    });
    expect(await core.getPassword(id)).toBe('secret');
  });

  it('changes and removes the password', async () => {
    const { api, core, passwords } = await setup();
    const { id } = await api.add(NAS);
    await api.update({ id, changes: { password: 'new' } });
    expect(await core.getPassword(id)).toBe('new');
    await api.update({ id, changes: { password: '' } });
    expect((await api.getById({ id }))?.has_password).toBe(false);
    expect(passwords.content.size).toBe(0);
  });

  it.each(['secret', ''])('keeps the old password %j when an update fails', async (password) => {
    const { api, core, preferences, passwords } = await setup();
    const { id } = await api.add({ ...NAS, password });
    preferences.set.mockRejectedValueOnce(new Error('full'));
    await expect(api.update({ id, changes: { host: 'x', password: 'new' } })).rejects.toThrow(
      'full',
    );
    expect(await core.getPassword(id)).toBe(password);
    expect([...passwords.content.values()]).toEqual(password ? [password] : []);
  });

  it.each([{ host: 'other' }, { port: 1 }, { protocol: 'https' as const }])(
    'forgets the connection info after %o',
    async (changes) => {
      const { api, core } = await setup();
      const { id } = await api.add(NAS);
      core.setConnectionInfo(id, INFO);
      await api.update({ id, changes });
      expect(core.getConnectionInfo(id)).toEqual({
        exportAvailable: null,
        webapiVersion: null,
        qbVersion: null,
      });
    },
  );

  it('does not update an unknown server', async () => {
    const { api, passwords } = await setup();
    expect(await api.update({ id: 'x', changes: { password: 'p' } })).toEqual({ updated: false });
    expect(passwords.content.size).toBe(0);
    await expect(api.update({ id: 'x' } as never)).rejects.toThrow('No changes provided.');
  });

  it('deletes the server, its password and its session', async () => {
    const { api, passwords } = await setup();
    const { id } = await api.add(NAS);
    getCookieJar().set(id, 'SID=a');
    expect(await api.delete({ id })).toEqual({ deleted: true });
    expect(await api.list()).toEqual([]);
    expect(passwords.content.size).toBe(0);
    expect(getCookieJar().has(id)).toBe(false);
    expect(await api.delete({ id })).toEqual({ deleted: false });
  });

  it('deletes the notes of the server and leaves those of the others', async () => {
    const { api, store } = await setup();
    const { id } = await api.add(NAS);
    await store.update((data) => {
      data.settings[`TorrentNotesService.${id}`] = '{}';
      data.settings['TorrentNotesService.other'] = '{}';
    });
    await api.delete({ id });
    expect(Object.keys(store.data.settings)).toEqual(['TorrentNotesService.other']);
  });

  it('deletes the server even if its password cannot be removed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api, passwords } = await setup();
    const { id } = await api.add(NAS);
    passwords.removeItem.mockRejectedValueOnce(new Error('locked'));
    expect(await api.delete({ id })).toEqual({ deleted: true });
    expect(log).toHaveBeenCalled();
  });

  it('finds servers by id and host', async () => {
    const { api } = await setup();
    const { id } = await api.add(NAS);
    expect((await api.getByHost({ host: 'nas' }))?.id).toBe(id);
    expect(await api.getByHost({ host: 'other' })).toBeNull();
    expect(await api.getById({ id: 'other' })).toBeNull();
  });

  it('gives the core the address only', async () => {
    const { api, core } = await setup();
    const { id } = await api.add(NAS);
    expect(core.getTarget(id)).toEqual({
      protocol: 'http',
      host: 'nas',
      port: 8080,
      username: 'admin',
    });
    expect(core.getTarget('other')).toBeNull();
  });

  it('says when the stored password is gone', async () => {
    const { api, core, passwords } = await setup();
    const { id } = await api.add(NAS);
    passwords.content.clear();
    await expect(core.getPassword(id)).rejects.toThrow(
      "The stored password is missing. Enter it again in the server's settings.",
    );
  });

  it('shows new connection info at once and logs a failed write', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api, core, preferences } = await setup();
    const { id } = await api.add(NAS);
    preferences.set.mockRejectedValueOnce(new Error('full'));
    core.setConnectionInfo(id, INFO);
    expect(core.getConnectionInfo(id)).toEqual(INFO);
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
  });
});
