import type { BbeServerInfo } from '@bitbutler/shared';
import { getCorePlatform } from '../platform.js';
import { qbCall } from './client.js';
import { qbRequest } from './session.js';

export function getWebapiVersion(serverId: string): string | null {
  return getCorePlatform().servers.getConnectionInfo(serverId).webapiVersion;
}

async function probeFullMode(serverId: string): Promise<boolean> {
  try {
    await qbRequest({ id: serverId, path: '/api/v2/torrents/export', responseType: 'bytes' });
    return true;
  } catch (err) {
    try {
      const { status } = JSON.parse(err as string) as { status?: number };
      return status !== 404;
    } catch {
      return false;
    }
  }
}

export async function resolveFullMode(serverId: string): Promise<boolean> {
  // Only a yes is final: a server without it gets it with an update.
  return (
    getCorePlatform().servers.getConnectionInfo(serverId).exportAvailable === 1 ||
    probeFullMode(serverId)
  );
}

export async function refreshServerInfo(serverId: string): Promise<BbeServerInfo> {
  const [webapiVersion, qbVersion, isFullMode] = await Promise.all([
    qbCall<string>(serverId, { path: '/api/v2/app/webapiVersion' }),
    qbCall<string>(serverId, { path: '/api/v2/app/version' }),
    resolveFullMode(serverId),
  ]);
  const info: BbeServerInfo = {
    webapiVersion: webapiVersion.trim(),
    qbVersion: qbVersion.trim(),
    isFullMode,
  };
  getCorePlatform().servers.setConnectionInfo(serverId, {
    exportAvailable: isFullMode ? 1 : 0,
    webapiVersion: info.webapiVersion,
    qbVersion: info.qbVersion,
  });
  return info;
}
