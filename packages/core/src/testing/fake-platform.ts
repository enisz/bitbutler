import { vi } from 'vitest';
import type { CorePlatform } from '../platform.js';

/** A platform for specs: every function is a mock, with one local server. */
export function createFakePlatform(): CorePlatform {
  return {
    sendHttp: vi.fn(),
    servers: {
      getTarget: vi.fn(() => ({
        protocol: 'http',
        host: 'localhost',
        port: 8080,
        username: 'admin',
      })),
      getPassword: vi.fn(async () => 'secret'),
      getConnectionInfo: vi.fn(() => ({
        exportAvailable: null,
        webapiVersion: null,
        qbVersion: null,
      })),
      setConnectionInfo: vi.fn(),
    },
    files: { read: vi.fn(), delete: vi.fn() },
    events: { poll: vi.fn(), addJob: vi.fn(), session: vi.fn(), serverState: vi.fn() },
  };
}
