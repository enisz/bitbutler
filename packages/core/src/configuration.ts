import type { AppPlatform, BbcFile, BbcMetadata, BbcServer } from '@bitbutler/shared';
import { mergeServerData } from './server-data.js';
import { requireNonEmptyHost, requirePort, requireString } from './server-validation.js';

export const BBC_VERSION = 1;

export type ConfigurationServer = Omit<BbcServer, 'settings'>;

// Server-scoped settings rows are named <Service>.<serverId>.
const SERVER_SCOPED_ID = /^(.+)\.([^.]+)$/;

/** The configuration file of the given servers and settings rows. */
export function buildConfiguration(
  rows: ConfigurationServer[],
  settingsRows: { id: string; json: string }[],
): BbcFile {
  const servers: Record<string, BbcServer> = {};
  for (const row of rows) servers[row.id] = { ...row, settings: {} };

  const settings: Record<string, unknown> = {};
  for (const row of settingsRows) {
    let value: unknown;
    try {
      value = JSON.parse(row.json);
    } catch {
      continue;
    }

    const scoped = SERVER_SCOPED_ID.exec(row.id);
    if (scoped && Object.hasOwn(servers, scoped[2])) {
      servers[scoped[2]].settings[scoped[1]] = value;
    } else if (!row.id.includes('.')) {
      // Dotted ids that match no server (empty or deleted server id) are leftovers, not settings.
      settings[row.id] = value;
    }
  }

  return { version: BBC_VERSION, exported_at: Date.now(), settings, servers };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBlobs(value: unknown, label: string): Record<string, unknown> {
  if (!isPlainObject(value)) throw new Error(`Invalid configuration file: ${label} is malformed.`);
  const out: Record<string, unknown> = {};
  for (const [key, blob] of Object.entries(value)) {
    if (key === '__proto__' || key === '' || key.includes('.')) {
      throw new Error(`Invalid configuration file: ${label} has an invalid key '${key}'.`);
    }
    if (!isPlainObject(blob)) {
      throw new Error(`Invalid configuration file: '${key}' in ${label} is not an object.`);
    }
    out[key] = blob;
  }
  return out;
}

function parseServer(key: string, value: unknown): BbcServer {
  if (!isPlainObject(value)) throw new Error('Invalid configuration file: a server is malformed.');

  const id = requireString(value['id'], 'id');
  if (id !== key || id.includes('.') || id === '__proto__') {
    throw new Error(`Invalid configuration file: server id '${key}' is invalid.`);
  }
  if (value['protocol'] !== 'http' && value['protocol'] !== 'https') {
    throw new Error(`Invalid configuration file: server '${id}' has an invalid protocol.`);
  }
  if (typeof value['auto_login'] !== 'boolean') {
    throw new Error(`Invalid configuration file: server '${id}' has an invalid auto_login.`);
  }

  return {
    id,
    name: requireString(value['name'], 'name'),
    host: requireNonEmptyHost(value['host'], 'host'),
    protocol: value['protocol'],
    port: requirePort(value['port'], 'port'),
    auto_login: value['auto_login'],
    created_at: requireString(value['created_at'], 'created_at'),
    settings: parseBlobs(value['settings'], `settings of server '${id}'`),
  };
}

export function parseConfiguration(raw: string): BbcFile {
  let doc: unknown;
  try {
    doc = JSON.parse(raw);
  } catch {
    throw new Error('Invalid configuration file: not valid JSON.');
  }
  if (!isPlainObject(doc)) throw new Error('Invalid configuration file.');

  const version = doc['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('Invalid configuration file: missing or invalid version.');
  }
  if (version > BBC_VERSION) {
    throw new Error(
      `This configuration file was made by a newer version of BitButler (file version ${version}).`,
    );
  }

  const exportedAt = doc['exported_at'];
  if (typeof exportedAt !== 'number' || !Number.isFinite(exportedAt)) {
    throw new Error('Invalid configuration file: missing or invalid exported_at.');
  }

  if (!isPlainObject(doc['servers'])) {
    throw new Error('Invalid configuration file: servers is malformed.');
  }
  const servers: Record<string, BbcServer> = {};
  for (const [key, value] of Object.entries(doc['servers'])) {
    servers[key] = parseServer(key, value);
  }

  return {
    version,
    exported_at: exportedAt,
    settings: parseBlobs(doc['settings'], 'settings'),
    servers,
  };
}

export function describeConfiguration(file: BbcFile, localServerIds: string[]): BbcMetadata {
  const local = new Set(localServerIds);
  return {
    version: file.version,
    exportedAt: file.exported_at,
    hasSettings: Object.keys(file.settings).length > 0,
    servers: Object.values(file.servers).map((server) => ({
      id: server.id,
      name: server.name,
      host: server.host,
      port: server.port,
      exists: local.has(server.id),
    })),
  };
}

export interface ImportPlan {
  settings: { id: string; json: string }[];
  /** Clear the flag of the local servers first: one of the imported ones logs in automatically. */
  clearAutoLogin: boolean;
  servers: {
    server: ConfigurationServer;
    exists: boolean;
    /** Points somewhere else now: drop its credentials, connection info and session. */
    resetConnection: boolean;
  }[];
}

/** What importing the selected parts of a file changes, without touching the storage. */
export function planImport(
  file: BbcFile,
  selection: { applySettings: boolean; serverIds: string[]; platform?: AppPlatform },
  local: Map<string, { host: string; port: number; protocol: string }>,
  /** The stored JSON of a settings row on this device. */
  localSetting: (id: string) => string | undefined,
): ImportPlan {
  const desktop = (selection.platform ?? 'desktop') === 'desktop';
  // Startup options and path mappings need the desktop; elsewhere they are left out.
  const usable = (service: string, blob: unknown): unknown => {
    if (desktop || typeof blob !== 'object' || blob === null) return blob;
    const unsupported =
      service === 'GeneralSettingsService'
        ? 'startup'
        : service === 'ServerSettingsService'
          ? 'pathMappings'
          : null;
    return Object.fromEntries(Object.entries(blob).filter(([key]) => key !== unsupported));
  };

  for (const id of selection.serverIds) {
    if (!Object.hasOwn(file.servers, id)) throw new Error(`Server ${id} is not in the file.`);
  }
  const wanted = new Set(selection.serverIds);
  const selected = Object.values(file.servers).filter((server) => wanted.has(server.id));
  // Only one server may auto-login: the first selected one in file order.
  const autoLoginId = selected.find((server) => server.auto_login)?.id;

  const settings: ImportPlan['settings'] = [];
  if (selection.applySettings) {
    for (const [id, blob] of Object.entries(file.settings)) {
      settings.push({ id, json: JSON.stringify(usable(id, blob)) });
    }
  }

  const servers = selected.map(({ settings: serverSettings, ...server }) => {
    for (const [service, blob] of Object.entries(serverSettings)) {
      const id = `${service}.${server.id}`;
      const value = mergeServerData(service, localSetting(id), usable(service, blob));
      settings.push({ id, json: JSON.stringify(value) });
    }

    const existing = local.get(server.id);
    return {
      server: { ...server, auto_login: server.id === autoLoginId },
      exists: !!existing,
      resetConnection:
        !!existing &&
        (existing.host !== server.host ||
          existing.port !== server.port ||
          existing.protocol !== server.protocol),
    };
  });

  return { settings, clearAutoLogin: !!autoLoginId, servers };
}
