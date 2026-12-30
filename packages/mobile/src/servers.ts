import type { CorePlatform } from '@bitbutler/core/platform.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import { serverDataIds } from '@bitbutler/core/server-data.js';
import { requireNonEmptyHost, requireString } from '@bitbutler/core/server-validation.js';
import {
  changesConnection,
  normalizeNewServer,
  normalizeServerChanges,
} from '@bitbutler/core/servers.js';
import type { BitButlerAPI } from '@bitbutler/shared';
import type { MobileStore, StoredServer } from './store.js';

export interface PasswordStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface MobileServers {
  api: BitButlerAPI['server'];
  core: CorePlatform['servers'];
  /** Removes the password and the session of a server; a failure is logged, not thrown. */
  forget(id: string): Promise<void>;
}

/** What is known about the qBittorrent behind an address: nothing, until the next login. */
export const NO_CONNECTION_INFO = {
  export_available: null,
  webapi_version: null,
  qb_version: null,
} as const;

const passwordKey = (id: string): string => `password.${id}`;

export function createServers(store: MobileStore, passwords: PasswordStorage): MobileServers {
  const find = (id: string): StoredServer | undefined =>
    store.data.servers.find((server) => server.id === id);

  async function forget(id: string): Promise<void> {
    getCookieJar().delete(id);
    try {
      await passwords.removeItem(passwordKey(id));
    } catch (error) {
      console.error(`[BitButler][server] Could not remove the password of server ${id}.`, error);
    }
  }

  return {
    forget,

    api: {
      async list() {
        return [...store.data.servers].sort((a, b) => compare(b.created_at, a.created_at));
      },

      async add(input) {
        const { password, ...server } = normalizeNewServer(input);
        const id = server.id ?? crypto.randomUUID();
        if (find(id)) throw new Error('A server with the same id already exists.');

        const row: StoredServer = {
          id,
          name: server.name,
          host: server.host,
          protocol: server.protocol,
          port: server.port,
          username: server.username ?? '',
          auto_login: server.auto_login ?? false,
          created_at: new Date().toISOString(),
          has_password: !!password,
          ...NO_CONNECTION_INFO,
        };

        if (password) await passwords.setItem(passwordKey(id), password);
        try {
          await store.update(({ servers }) => {
            if (row.auto_login) clearAutoLogin(servers);
            servers.push(row);
          });
        } catch (error) {
          await forget(id);
          throw error;
        }
        console.info(`[BitButler][server] Added server ${id}.`);
        return { id };
      },

      async update(payload) {
        const id = requireString(payload?.id, 'id');
        if (!payload.changes || typeof payload.changes !== 'object') {
          throw new Error('No changes provided.');
        }
        const input = payload.changes as Record<string, unknown>;
        const { password, ...changes } = normalizeServerChanges(input);
        if (!find(id)) return { updated: false };

        const key = passwordKey(id);
        const oldPassword = password ? await passwords.getItem(key) : null;
        if (password) await passwords.setItem(key, password);
        try {
          await store.update(({ servers }) => {
            const server = servers.find((s) => s.id === id);
            if (!server) return;
            if (changes.auto_login) clearAutoLogin(servers);
            Object.assign(server, changes);
            if (password !== undefined) server.has_password = !!password;
            if (changesConnection(input)) Object.assign(server, NO_CONNECTION_INFO);
          });
        } catch (error) {
          // The server keeps its old address, so it has to keep its old password too.
          if (password && oldPassword !== null) await passwords.setItem(key, oldPassword);
          else if (password) await passwords.removeItem(key);
          throw error;
        }
        if (password === null) await passwords.removeItem(passwordKey(id));
        console.info(`[BitButler][server] Updated server ${id}.`);
        return { updated: true };
      },

      async delete(payload) {
        const id = requireString(payload?.id, 'id');
        if (!find(id)) return { deleted: false };
        await store.update((data) => {
          data.servers = data.servers.filter((server) => server.id !== id);
          for (const settingId of serverDataIds(id)) delete data.settings[settingId];
        });
        await forget(id);
        console.info(`[BitButler][server] Deleted server ${id}.`);
        return { deleted: true };
      },

      async getById(payload) {
        return find(requireString(payload?.id, 'id')) ?? null;
      },

      async getByHost(payload) {
        const host = requireNonEmptyHost(payload?.host, 'host');
        return store.data.servers.find((server) => server.host === host) ?? null;
      },

      // Only the desktop's menu and tray need to know.
      setActive: () => undefined,
    },

    core: {
      getTarget(id) {
        const server = find(id);
        if (!server) return null;
        const { protocol, host, port, username } = server;
        return { protocol, host, port, username };
      },

      async getPassword(id) {
        if (!find(id)?.has_password) return '';
        const password = await passwords.getItem(passwordKey(id));
        if (password === null) {
          throw new Error(
            "The stored password is missing. Enter it again in the server's settings.",
          );
        }
        return password;
      },

      getConnectionInfo(id) {
        const server = find(id);
        return {
          exportAvailable: server?.export_available ?? null,
          webapiVersion: server?.webapi_version ?? null,
          qbVersion: server?.qb_version ?? null,
        };
      },

      setConnectionInfo(id, info) {
        store
          .update(({ servers }) => {
            const server = servers.find((s) => s.id === id);
            if (!server) return;
            server.export_available = info.exportAvailable;
            server.webapi_version = info.webapiVersion;
            server.qb_version = info.qbVersion;
          })
          .catch((error: unknown) => {
            console.error(`[BitButler][server] Could not store the info of server ${id}.`, error);
          });
      },
    },
  };
}

export function clearAutoLogin(servers: StoredServer[]): void {
  for (const server of servers) server.auto_login = false;
}

/** Orders text by its code units, as SQLite does. */
export function compare(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
