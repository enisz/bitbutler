import {
  buildConfiguration,
  describeConfiguration,
  parseConfiguration,
  planImport,
} from '@bitbutler/core/configuration.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import type { BbcFile, BitButlerAPI } from '@bitbutler/shared';
import type { PickedFile } from './file-picker.js';
import { NO_CONNECTION_INFO, clearAutoLogin, compare } from './servers.js';
import type { ShareFiles } from './shared-files.js';
import type { MobileStore } from './store.js';

interface ConfigurationDeps {
  store: MobileStore;
  forget(id: string): Promise<void>;
  shareFiles: ShareFiles;
  pickFile(): Promise<PickedFile | undefined>;
}

/** Export goes to the share sheet; import reads a picked file, which stays in memory. */
export function createConfiguration(deps: ConfigurationDeps): BitButlerAPI['config'] {
  const { store } = deps;
  const picked = new Map<string, Uint8Array>();

  function parsePicked(path: string | undefined): BbcFile {
    const data = picked.get(path ?? '');
    if (!data) throw new Error('Only a picked file can be read.');
    return parseConfiguration(new TextDecoder().decode(data));
  }

  return {
    async exportToFile() {
      const file = buildFromStore(store);
      const name = `bitbutler-${new Date().toISOString().slice(0, 10)}.bbc`;
      const data = new TextEncoder().encode(JSON.stringify(file, null, 2));
      const shared = await deps.shareFiles([{ name, data }]);
      return shared ? { canceled: false, path: name } : { canceled: true };
    },

    async openPicker() {
      const file = await deps.pickFile();
      if (!file) return undefined;
      // Any name is fine: Android may rename a file of a type it does not know. What is not a
      // configuration fails in read(), where the import dialog shows the error.
      const path = `picked/${crypto.randomUUID()}/${file.name}`;
      picked.clear();
      picked.set(path, file.data);
      return path;
    },

    async read(payload) {
      return describeConfiguration(
        parsePicked(payload?.path),
        store.data.servers.map((server) => server.id),
      );
    },

    async importFile(payload) {
      const file = parsePicked(payload?.path);
      const { path, applySettings, serverIds } = payload;
      if (typeof applySettings !== 'boolean') {
        throw new Error("Field 'applySettings' must be a boolean.");
      }
      if (!Array.isArray(serverIds) || serverIds.some((id) => typeof id !== 'string')) {
        throw new Error("Field 'serverIds' must be an array of strings.");
      }

      const plan = planImport(
        file,
        { applySettings, serverIds, platform: 'mobile' },
        new Map(store.data.servers.map((server) => [server.id, server])),
        (id) => store.data.settings[id],
      );
      const moved = plan.servers.filter((s) => s.resetConnection).map((s) => s.server.id);
      // The old session must not be sent to the new address, not even while the change is written.
      const sessions = moved.map((id) => [id, getCookieJar().get(id)] as const);
      for (const id of moved) getCookieJar().delete(id);

      await store
        .update((data) => {
          if (plan.clearAutoLogin) clearAutoLogin(data.servers);
          for (const { id, json } of plan.settings) data.settings[id] = json;

          for (const { server, resetConnection } of plan.servers) {
            const noCredentials = { username: '', has_password: false, ...NO_CONNECTION_INFO };
            const existing = data.servers.find((s) => s.id === server.id);
            if (!existing) {
              data.servers.push({ ...server, ...noCredentials });
              continue;
            }
            const { name, host, protocol, port, auto_login } = server;
            Object.assign(existing, { name, host, protocol, port, auto_login });
            if (resetConnection) Object.assign(existing, noCredentials);
          }
        })
        .catch((error: unknown) => {
          for (const [id, cookie] of sessions) if (cookie) getCookieJar().set(id, cookie);
          throw error;
        });

      for (const id of moved) await deps.forget(id);
      picked.delete(path);
      return { settings: applySettings, servers: plan.servers.length };
    },
  };
}

// Ordered as the desktop writes it: servers by age, then id; settings by id.
function buildFromStore(store: MobileStore): BbcFile {
  const { servers, settings } = store.data;
  return buildConfiguration(
    [...servers]
      .sort((a, b) => compare(a.created_at, b.created_at) || compare(a.id, b.id))
      .map(({ id, name, host, protocol, port, auto_login, created_at }) => ({
        id,
        name,
        host,
        protocol,
        port,
        auto_login,
        created_at,
      })),
    Object.entries(settings)
      .sort(([a], [b]) => compare(a, b))
      .map(([id, json]) => ({ id, json })),
  );
}
