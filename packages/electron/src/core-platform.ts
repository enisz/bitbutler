import { type CorePlatform, setCorePlatform } from '@bitbutler/core/platform.js';
import { ipcMain, safeStorage } from 'electron';
import fs from 'node:fs';
import db from './db.js';
import { sendHttp } from './http-client.js';
import { getActiveServerId, getConnectionInfo, setConnectionInfo } from './ipc/server.js';
import { getMainWindow } from './main.js';
import { rebuildMenu } from './menu.js';
import { observeServerState } from './qb/global-limits.js';
import { rebuildTrayMenu } from './tray.js';

interface ServerRow {
  host: string;
  protocol: string;
  port: number;
  username: string;
  password: Buffer | null;
}

const stmtGetServer = db.prepare<[string], ServerRow>(`
  SELECT protocol, host, port, username, password
  FROM servers
  WHERE id = ?
`);

function decryptPassword(passwordBlob: Buffer | Uint8Array | null): string {
  if (!passwordBlob) return '';
  const buf = Buffer.isBuffer(passwordBlob) ? passwordBlob : Buffer.from(passwordBlob);
  try {
    return safeStorage.decryptString(buf);
  } catch (error) {
    console.error('[BitButler][qbittorrent] Failed to decrypt stored password.', error);
    throw error;
  }
}

function sendToWindow(channel: string, payload: unknown): void {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/** What the core needs from the desktop app. */
export const electronPlatform: CorePlatform = {
  sendHttp,
  servers: {
    getTarget(id) {
      const row = stmtGetServer.get(id);
      if (!row) return null;
      const { protocol, host, port, username } = row;
      return { protocol, host, port, username };
    },
    getPassword: async (id) => decryptPassword(stmtGetServer.get(id)?.password ?? null),
    getConnectionInfo,
    setConnectionInfo,
  },
  files: {
    read: (path) => fs.promises.readFile(path),
    delete: (path) => fs.promises.unlink(path),
  },
  events: {
    poll: (event) => sendToWindow('qb:pollEvent', event),
    addJob: (job) => sendToWindow('qb:torrentAddJobUpdate', job),
    session(serverId, state) {
      if (state === 'logged-in') {
        ipcMain.emit('server:set-active', null, serverId);
      } else if (getActiveServerId() === serverId) {
        ipcMain.emit('server:set-active', null, null);
      }
      rebuildMenu();
      rebuildTrayMenu();
    },
    serverState: observeServerState,
  },
};

export function installCorePlatform(): void {
  setCorePlatform(electronPlatform);
}
