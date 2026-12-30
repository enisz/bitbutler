import { planImport } from '@bitbutler/core/configuration.js';
import { getCookieJar } from '@bitbutler/core/qb/session.js';
import type { AppPlatform, BbcFile, BbcImportResult } from '@bitbutler/shared';
import db from './db.js';
import { rebuildMenu } from './menu.js';

interface ExistingServer {
  host: string;
  port: number;
  protocol: string;
}

const stmtExisting = db.prepare<[string], ExistingServer>(
  `SELECT host, port, protocol FROM servers WHERE id = ?`,
);

const stmtSetting = db.prepare<[string], { json: string }>(
  `SELECT json FROM settings WHERE id = ?`,
);

const stmtUpsertSetting = db.prepare<[string, string]>(`
  INSERT INTO settings (id, json) VALUES (?, ?)
  ON CONFLICT(id) DO UPDATE SET json = excluded.json
`);

const stmtUnsetAutoLogin = db.prepare(`UPDATE servers SET auto_login = 0 WHERE auto_login = 1`);

const stmtUpdateServer = db.prepare(`
  UPDATE servers SET
    name = @name, host = @host, protocol = @protocol, port = @port, auto_login = @auto_login
  WHERE id = @id
`);

// A server that is pointed somewhere else must not carry its old credentials along.
const stmtResetConnection = db.prepare<[string]>(`
  UPDATE servers SET
    export_available = NULL, webapi_version = NULL, qb_version = NULL, removed_limits = NULL,
    username = '', password = NULL
  WHERE id = ?
`);

// Imported servers carry no credentials: empty username, NULL password.
const stmtInsertServer = db.prepare(`
  INSERT INTO servers (id, name, host, protocol, port, username, password, auto_login, created_at)
  VALUES (@id, @name, @host, @protocol, @port, '', NULL, @auto_login, @created_at)
`);

export function applyConfiguration(
  file: BbcFile,
  selection: { applySettings: boolean; serverIds: string[]; platform?: AppPlatform },
): BbcImportResult {
  const local = new Map<string, ExistingServer>();
  for (const id of selection.serverIds) {
    const existing = stmtExisting.get(id);
    if (existing) local.set(id, existing);
  }
  const plan = planImport(file, selection, local, (id) => stmtSetting.get(id)?.json);
  const droppedCookies: string[] = [];

  const tx = db.transaction(() => {
    if (plan.clearAutoLogin) stmtUnsetAutoLogin.run();

    for (const { id, json } of plan.settings) stmtUpsertSetting.run(id, json);

    for (const { server, exists, resetConnection } of plan.servers) {
      const row = { ...server, auto_login: server.auto_login ? 1 : 0 };

      if (!exists) {
        stmtInsertServer.run(row);
        continue;
      }

      stmtUpdateServer.run(row);
      if (resetConnection) {
        stmtResetConnection.run(server.id);
        droppedCookies.push(server.id);
      }
    }
  });

  tx();

  const cookieJar = getCookieJar();
  for (const id of droppedCookies) cookieJar.delete(id);
  rebuildMenu();

  return { settings: selection.applySettings, servers: plan.servers.length };
}
