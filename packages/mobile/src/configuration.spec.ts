import { parseConfiguration } from '@bitbutler/core/configuration.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import type { BbcFile } from '@bitbutler/shared';
import { describe, expect, it, vi } from 'vitest';
import { createConfiguration } from './configuration.js';
import type { PickedFile } from './file-picker.js';
import { MobileStore, type StoredServer } from './store.js';
import { createFakePreferences } from './testing/fake-storage.js';

function server(id: string, overrides: Partial<StoredServer> = {}): StoredServer {
  return {
    id,
    name: id,
    host: 'nas',
    protocol: 'http',
    port: 8080,
    username: 'private-user',
    auto_login: false,
    created_at: '2026-01-01T00:00:00.000Z',
    has_password: true,
    export_available: 1,
    webapi_version: '2.11',
    qb_version: 'v5.0',
    ...overrides,
  };
}

function fileOf(servers: Partial<BbcFile['servers'][string]>[], settings = {}): PickedFile {
  const entries = servers.map((s) => [
    s.id,
    {
      name: s.id,
      host: 'nas',
      protocol: 'http',
      port: 8080,
      auto_login: false,
      created_at: '2026-02-02T00:00:00.000Z',
      settings: {},
      ...s,
    },
  ]);
  const doc = { version: 1, exported_at: 1, settings, servers: Object.fromEntries(entries) };
  return { name: 'my.bbc', data: new TextEncoder().encode(JSON.stringify(doc)) };
}

async function setup(servers: StoredServer[] = [], settings: Record<string, string> = {}) {
  const preferences = createFakePreferences({
    database: JSON.stringify({ version: 1, servers, settings }),
  });
  const store = await MobileStore.open(preferences);
  const forget = vi.fn(async () => undefined);
  const shareFiles = vi.fn(async (_: PickedFile[]) => true);
  const pickFile = vi.fn(async (): Promise<PickedFile | undefined> => undefined);
  const config = createConfiguration({ store, forget, shareFiles, pickFile });
  const pick = async (file: PickedFile) => {
    pickFile.mockResolvedValueOnce(file);
    return (await config.openPicker())!;
  };
  return { preferences, store, forget, shareFiles, pickFile, config, pick };
}

describe('createConfiguration', () => {
  it('exports the configuration without credentials', async () => {
    const { config, shareFiles } = await setup(
      [
        server('b', { created_at: '2026-01-02T00:00:00.000Z' }),
        server('c'),
        server('a', { created_at: '2026-01-02T00:00:00.000Z' }),
      ],
      { Z: '{"z":1}', A: '{"a":1}', 'ServerSettingsService.a': '{"polling":{}}' },
    );
    const name = `bitbutler-${new Date().toISOString().slice(0, 10)}.bbc`;
    expect(await config.exportToFile()).toEqual({ canceled: false, path: name });

    const [file] = shareFiles.mock.calls[0][0];
    expect(file.name).toBe(name);
    const text = new TextDecoder().decode(file.data);
    expect(text).not.toMatch(/password|private-user/);
    const parsed = parseConfiguration(text);
    expect(Object.keys(parsed.servers)).toEqual(['c', 'a', 'b']);
    expect(Object.keys(parsed.settings)).toEqual(['A', 'Z']);
    expect(parsed.servers['a'].settings).toEqual({ ServerSettingsService: { polling: {} } });
  });

  it('reports a closed share sheet', async () => {
    const { config, shareFiles } = await setup();
    shareFiles.mockResolvedValueOnce(false);
    expect(await config.exportToFile()).toEqual({ canceled: true });
  });

  it('picks a file', async () => {
    const { config, pick } = await setup();
    expect(await config.openPicker()).toBeUndefined();
    expect(await pick(fileOf([]))).toMatch(/\/my\.bbc$/);
  });

  it('reports a file that is not a configuration when it is read', async () => {
    const { config, pick } = await setup();
    const path = await pick({ name: 'photo.jpg', data: Uint8Array.of(255, 216) });
    await expect(config.read({ path })).rejects.toThrow('Invalid configuration file');
  });

  it('describes a picked file only', async () => {
    const { config, pick } = await setup([server('a')]);
    await expect(config.read({ path: 'other.bbc' })).rejects.toThrow(
      'Only a picked file can be read.',
    );
    const metadata = await config.read({ path: await pick(fileOf([{ id: 'a' }, { id: 'n' }])) });
    expect(metadata.servers.map((s) => [s.id, s.exists])).toEqual([
      ['a', true],
      ['n', false],
    ]);
  });

  it('imports a new server without credentials', async () => {
    const { config, pick, store, forget } = await setup();
    const path = await pick(fileOf([{ id: 'n' }]));
    expect(await config.importFile({ path, applySettings: false, serverIds: ['n'] })).toEqual({
      settings: false,
      servers: 1,
    });
    expect(store.data.servers).toEqual([
      server('n', {
        username: '',
        has_password: false,
        created_at: '2026-02-02T00:00:00.000Z',
        export_available: null,
        webapi_version: null,
        qb_version: null,
      }),
    ]);
    expect(forget).not.toHaveBeenCalled();
  });

  it('keeps the credentials of a server at the same address', async () => {
    const { config, pick, store, forget } = await setup([
      server('a'),
      server('b', { auto_login: true }),
    ]);
    const path = await pick(fileOf([{ id: 'a', name: 'New', auto_login: true }]));
    await config.importFile({ path, applySettings: false, serverIds: ['a'] });
    expect(store.data.servers).toEqual([
      server('a', { name: 'New', auto_login: true }),
      server('b'),
    ]);
    expect(forget).not.toHaveBeenCalled();
  });

  it('drops the credentials of a server that moved', async () => {
    const { config, pick, store, forget } = await setup([server('a')]);
    const path = await pick(fileOf([{ id: 'a', host: 'evil' }]));
    await config.importFile({ path, applySettings: false, serverIds: ['a'] });
    expect(store.data.servers[0]).toMatchObject({
      host: 'evil',
      username: '',
      has_password: false,
      export_available: null,
      webapi_version: null,
      qb_version: null,
    });
    expect(forget).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('imports the settings that work on a phone', async () => {
    const { config, pick, store } = await setup();
    const path = await pick(
      fileOf([{ id: 'n', settings: { ServerSettingsService: { pathMappings: [], polling: 1 } } }], {
        GeneralSettingsService: { startup: {}, language: 'hu' },
      }),
    );
    await config.importFile({ path, applySettings: true, serverIds: ['n'] });
    expect(store.data.settings).toEqual({
      GeneralSettingsService: '{"language":"hu"}',
      'ServerSettingsService.n': '{"polling":1}',
    });
  });

  it('writes once, and drops no credentials when that fails', async () => {
    const { config, pick, preferences, forget } = await setup([server('a')]);
    const path = await pick(fileOf([{ id: 'a', host: 'x' }, { id: 'n' }], { A: {} }));
    const payload = { path, applySettings: true, serverIds: ['a', 'n'] };
    getCookieJar().set('a', 'SID=a');
    preferences.set.mockRejectedValueOnce(new Error('full'));
    await expect(config.importFile(payload)).rejects.toThrow('full');
    expect(preferences.set).toHaveBeenCalledTimes(1);
    expect(forget).not.toHaveBeenCalled();
    expect(getCookieJar().get('a')).toBe('SID=a');

    await config.importFile(payload);
    expect(getCookieJar().has('a')).toBe(false);
    expect(preferences.set).toHaveBeenCalledTimes(2);
    await expect(config.importFile(payload)).rejects.toThrow('Only a picked file can be read.');
  });

  it('checks the payload', async () => {
    const { config, pick } = await setup();
    const path = await pick(fileOf([]));
    await expect(config.importFile({ path, serverIds: [] } as never)).rejects.toThrow(
      "Field 'applySettings' must be a boolean.",
    );
    await expect(
      config.importFile({ path, applySettings: true, serverIds: [1] } as never),
    ).rejects.toThrow("Field 'serverIds' must be an array of strings.");
  });
});
