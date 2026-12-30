import type { BbcFile, BbcServer } from '@bitbutler/shared';
import { describe, expect, it } from 'vitest';
import {
  buildConfiguration,
  describeConfiguration,
  parseConfiguration,
  planImport,
} from './configuration.js';

function validFile(): BbcFile {
  return {
    version: 1,
    exported_at: 1,
    settings: { GeneralSettingsService: { a: 1 } },
    servers: {
      s1: {
        id: 's1',
        name: 'One',
        host: 'one.example',
        protocol: 'https',
        port: 443,
        auto_login: false,
        created_at: '2026-01-01T00:00:00.000Z',
        settings: { ServerSettingsService: { b: 2 } },
      },
    },
  };
}

function withServer(patch: Record<string, unknown>): string {
  const file = validFile();
  Object.assign(file.servers['s1'], patch);
  return JSON.stringify(file);
}

describe('parseConfiguration', () => {
  it.each([
    ['not json', 'nope'],
    ['an array', '[]'],
    ['null', 'null'],
  ])('rejects %s', (_name, raw) => {
    expect(() => parseConfiguration(raw)).toThrow();
  });

  it.each([
    ['missing', undefined],
    ['zero', 0],
    ['negative', -1],
    ['fractional', 1.5],
    ['a string', '1'],
  ])('rejects a %s version', (_name, version) => {
    const file = { ...validFile(), version };
    expect(() => parseConfiguration(JSON.stringify(file))).toThrow();
  });

  it('rejects a newer version with a message that says so', () => {
    const file = { ...validFile(), version: 2 };
    expect(() => parseConfiguration(JSON.stringify(file))).toThrow(/newer/i);
  });

  it('rejects servers given as an array', () => {
    const file = { ...validFile(), servers: [] };
    expect(() => parseConfiguration(JSON.stringify(file))).toThrow();
  });

  it.each([
    ['port 0', { port: 0 }],
    ['port 70000', { port: 70000 }],
    ['an empty name', { name: '' }],
    ['a host with a slash', { host: 'a/b' }],
    ['an unknown protocol', { protocol: 'ftp' }],
    ['a non-boolean auto_login', { auto_login: 'yes' }],
    ['a non-object settings value', { settings: 'x' }],
    ['a null settings blob', { settings: { ServerSettingsService: null } }],
    ['an id with a dot', { id: 's.1' }],
    ['an id that differs from its key', { id: 'other' }],
  ])('rejects a server with %s', (_name, patch) => {
    expect(() => parseConfiguration(withServer(patch))).toThrow();
  });

  it('rejects a top-level settings key containing a dot', () => {
    const file = validFile();
    file.settings['ServerSettingsService.s1'] = { x: 1 };
    expect(() => parseConfiguration(JSON.stringify(file))).toThrow();
  });

  it('rejects a null top-level settings blob', () => {
    const file = validFile();
    file.settings['GeneralSettingsService'] = null;
    expect(() => parseConfiguration(JSON.stringify(file))).toThrow();
  });

  it('rejects __proto__ keys without polluting Object.prototype', () => {
    const raw = `{"version":1,"exported_at":1,"servers":{},"settings":{"__proto__":{"polluted":true}}}`;

    expect(() => parseConfiguration(raw)).toThrow();
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('buildConfiguration and describeConfiguration', () => {
  it('nests the server settings rows and marks the local servers', () => {
    const { settings: _settings, ...server } = validFile().servers['s1'];

    const built = buildConfiguration(
      [server],
      [{ id: 'ServerSettingsService.s1', json: '{"b":2}' }],
    );

    expect(built.servers['s1'].settings).toEqual({ ServerSettingsService: { b: 2 } });
    expect(describeConfiguration(built, ['s1']).servers[0].exists).toBe(true);
    expect(describeConfiguration(built, []).servers[0].exists).toBe(false);
  });
});

describe('planImport', () => {
  const server = (id: string, extra: Partial<BbcServer> = {}): BbcServer => ({
    ...validFile().servers['s1'],
    id,
    settings: {},
    ...extra,
  });
  const file = (servers: BbcServer[], settings: Record<string, unknown> = {}): BbcFile => ({
    version: 1,
    exported_at: 1,
    settings,
    servers: Object.fromEntries(servers.map((s) => [s.id, s])),
  });
  const local = (entries: [string, string][] = []) =>
    new Map(entries.map(([id, host]) => [id, { host, port: 443, protocol: 'https' }]));

  const none = () => undefined;

  it('rejects a server that is not in the file', () => {
    expect(() =>
      planImport(file([server('a')]), { applySettings: false, serverIds: ['x'] }, local(), none),
    ).toThrow('Server x is not in the file.');
  });

  it('keeps auto_login only on the first selected server in file order', () => {
    const plan = planImport(
      file([server('a', { auto_login: true }), server('b', { auto_login: true })]),
      { applySettings: false, serverIds: ['b', 'a'] },
      local(),
      none,
    );

    expect(plan.clearAutoLogin).toBe(true);
    expect(plan.servers.map((s) => [s.server.id, s.server.auto_login])).toEqual([
      ['a', true],
      ['b', false],
    ]);
  });

  it('resets the connection only of an existing server that points somewhere else', () => {
    const plan = planImport(
      file([server('moved'), server('same'), server('new')]),
      { applySettings: false, serverIds: ['moved', 'same', 'new'] },
      local([
        ['moved', 'old.example'],
        ['same', 'one.example'],
      ]),
      none,
    );

    expect(plan.clearAutoLogin).toBe(false);
    expect(plan.servers.map((s) => [s.server.id, s.exists, s.resetConnection])).toEqual([
      ['moved', true, true],
      ['same', true, false],
      ['new', false, false],
    ]);
  });

  const general = { language: 'hu', startup: { openAtLogin: true } };
  const serverSettings = { pollingInterval: 5, pathMappings: [] };
  const withSettings = file(
    [server('a', { settings: { ServerSettingsService: serverSettings } })],
    { GeneralSettingsService: general },
  );
  const parsed = (platform?: 'desktop' | 'mobile') =>
    planImport(
      withSettings,
      { applySettings: true, serverIds: ['a'], platform },
      local(),
      none,
    ).settings.map(({ id, json }) => [id, JSON.parse(json)]);

  it('leaves out what a mobile platform cannot use', () => {
    expect(parsed('mobile')).toEqual([
      ['GeneralSettingsService', { language: 'hu' }],
      ['ServerSettingsService.a', { pollingInterval: 5 }],
    ]);
  });

  it.each(['desktop' as const, undefined])('keeps everything on %s', (platform) => {
    expect(parsed(platform)).toEqual([
      ['GeneralSettingsService', general],
      ['ServerSettingsService.a', serverSettings],
    ]);
  });

  it('merges the notes of a server with those stored here', () => {
    const note = (text: string, updatedAt: number) => ({ text, updatedAt });
    const imported = { notes: { a: note('old', 1), b: note('new', 9) } };
    const stored: Record<string, string> = {
      'TorrentNotesService.s': JSON.stringify({ notes: { a: note('kept', 5) } }),
    };
    const plan = planImport(
      file([server('s', { settings: { TorrentNotesService: imported } })]),
      { applySettings: false, serverIds: ['s'] },
      local(),
      (id) => stored[id],
    );

    expect(plan.settings.map(({ id, json }) => [id, JSON.parse(json)])).toEqual([
      ['TorrentNotesService.s', { notes: { a: note('kept', 5), b: note('new', 9) } }],
    ]);
  });

  it('leaves the general settings out without applySettings', () => {
    const plan = planImport(
      withSettings,
      { applySettings: false, serverIds: ['a'] },
      local(),
      none,
    );

    expect(plan.settings.map((s) => s.id)).toEqual(['ServerSettingsService.a']);
  });
});
