import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '/fake' } }));
vi.mock('better-sqlite3', async () => {
  const actual = await vi.importActual<typeof import('better-sqlite3')>('better-sqlite3');
  return {
    default: class extends actual.default {
      constructor() {
        super(':memory:');
      }
    },
  };
});

// A stand-in for the server: like qBittorrent, the limit endpoints act on the set in use.
const server = vi.hoisted(() => ({
  alternative: false,
  normal: { upload: 0, download: 0 },
  alt: { upload: 0, download: 0 },
}));
const inUse = () => (server.alternative ? server.alt : server.normal);
vi.mock('@bitbutler/core/qb/transfer.js', () => ({
  speedLimitsMode: vi.fn(async () => server.alternative),
  uploadLimit: vi.fn(async () => inUse().upload),
  downloadLimit: vi.fn(async () => inUse().download),
  setUploadLimit: vi.fn(async (_id: string, v: number) => void (inUse().upload = v)),
  setDownloadLimit: vi.fn(async (_id: string, v: number) => void (inUse().download = v)),
}));

const MB = 1024 * 1024;

describe('global limits', () => {
  let limits: typeof import('./global-limits.js');
  let changed: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(async () => {
    vi.resetModules();
    server.alternative = false;
    server.normal = { upload: 5 * MB, download: 10 * MB };
    server.alt = { upload: 1 * MB, download: 2 * MB };
    const { default: db } = await import('../db.js');
    const insert = db.prepare(
      `INSERT INTO servers (id, name, host, protocol, port, username, created_at)
       VALUES (?, ?, 'h', 'http', 1, '', '')`,
    );
    insert.run('a', 'A');
    insert.run('b', 'B');
    limits = await import('./global-limits.js');
    changed = vi.fn<() => void>();
    limits.onGlobalLimitsChange(changed);
  });

  it('removes a limit, remembers it and puts it back', async () => {
    await limits.removeGlobalLimit('a', 'upload');
    expect(server.normal).toEqual({ upload: 0, download: 10 * MB });
    expect(limits.getRemovedLimit('a', 'upload', false)).toBe(5 * MB);
    expect(limits.getRemovedLimit('a', 'download', false)).toBeNull();
    expect(limits.getRemovedLimit('b', 'upload', false)).toBeNull();

    await limits.restoreGlobalLimit('a', 'upload', false);
    expect(server.normal.upload).toBe(5 * MB);
    expect(limits.getRemovedLimit('a', 'upload', false)).toBeNull();
    expect(limits.getGlobalLimits('a')?.upload).toBe(5 * MB);
  });

  it('keeps the normal and the alternative limit apart', async () => {
    await limits.removeGlobalLimit('a', 'download');
    server.alternative = true;
    expect((await limits.removeGlobalLimit('a', 'download')).alternative).toBe(true);
    expect(limits.getRemovedLimit('a', 'download', false)).toBe(10 * MB);
    expect(limits.getRemovedLimit('a', 'download', true)).toBe(2 * MB);
  });

  it('keeps the remembered value when a limit is removed twice', async () => {
    await limits.removeGlobalLimit('a', 'upload');
    await limits.removeGlobalLimit('a', 'upload');
    expect(limits.getRemovedLimit('a', 'upload', false)).toBe(5 * MB);
  });

  it('does not overwrite a limit set on the server in the meantime', async () => {
    await limits.removeGlobalLimit('a', 'upload');
    server.normal.upload = 3 * MB;
    await expect(limits.restoreGlobalLimit('a', 'upload', false)).rejects.toBeInstanceOf(
      limits.LimitChangedError,
    );
    expect(server.normal.upload).toBe(3 * MB);
    expect(limits.getGlobalLimits('a')?.upload).toBe(3 * MB);
  });

  it('does not restore into the other set', async () => {
    await limits.removeGlobalLimit('a', 'upload');
    server.alternative = true;
    server.alt.upload = 0;
    await expect(limits.restoreGlobalLimit('a', 'upload', false)).rejects.toBeInstanceOf(
      limits.LimitChangedError,
    );
    expect(server.alt.upload).toBe(0);
  });

  it('follows the maindata chunks and reports only real changes', () => {
    limits.observeServerState('a', { up_rate_limit: 1 });
    expect(limits.getGlobalLimits('a')).toBeNull();

    const full = { up_rate_limit: 1, dl_rate_limit: 2, use_alt_speed_limits: false };
    limits.observeServerState('a', full);
    limits.observeServerState('a', full);
    limits.observeServerState('a', { dl_info_speed: 9 });
    limits.observeServerState('a', undefined);
    expect(changed).toHaveBeenCalledTimes(1);

    limits.observeServerState('a', { up_rate_limit: 0 });
    expect(limits.getGlobalLimits('a')).toEqual({ alternative: false, upload: 0, download: 2 });
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
