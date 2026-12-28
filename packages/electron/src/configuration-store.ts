import {
  type ConfigurationServer,
  buildConfiguration,
  describeConfiguration,
} from '@bitbutler/core/configuration.js';
import type { BbcFile, BbcMetadata, ServerProtocol } from '@bitbutler/shared';
import db from './db.js';

interface ServerExportRow {
  id: string;
  name: string;
  host: string;
  protocol: string;
  port: number;
  auto_login: number;
  created_at: string;
}

const stmtServers = db.prepare<[], ServerExportRow>(`
  SELECT id, name, host, protocol, port, auto_login, created_at
  FROM servers
  ORDER BY datetime(created_at) ASC, id ASC
`);

const stmtSettings = db.prepare<[], { id: string; json: string }>(`
  SELECT id, json FROM settings ORDER BY id ASC
`);

const stmtServerIds = db.prepare<[], { id: string }>(`SELECT id FROM servers`);

export function readConfigurationFromDb(): BbcFile {
  const servers: ConfigurationServer[] = stmtServers.all().map((row) => ({
    ...row,
    protocol: row.protocol as ServerProtocol,
    auto_login: row.auto_login === 1,
  }));
  return buildConfiguration(servers, stmtSettings.all());
}

export function describeForDb(file: BbcFile): BbcMetadata {
  return describeConfiguration(
    file,
    stmtServerIds.all().map((row) => row.id),
  );
}
