import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/fake' },
}));

const legacySetup = vi.hoisted(() => ({
  run: null as null | ((db: { exec: (sql: string) => void }) => void),
}));

vi.mock('better-sqlite3', async () => {
  const actual = await vi.importActual<typeof import('better-sqlite3')>('better-sqlite3');
  const RealDatabase = actual.default;
  return {
    default: class extends RealDatabase {
      constructor() {
        super(':memory:');
        legacySetup.run?.(this);
      }
    },
  };
});

interface QueryableDb {
  prepare: (sql: string) => { all: (...params: unknown[]) => unknown[] };
}

const namesOf = (db: QueryableDb, type: string): string[] =>
  (db.prepare('SELECT name FROM sqlite_master WHERE type = ?').all(type) as { name: string }[]).map(
    (r) => r.name,
  );

describe('legacy logs table', () => {
  beforeEach(() => {
    vi.resetModules();
    legacySetup.run = null;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('does not create a logs table on a fresh database', async () => {
    const { default: db } = await import('./db.js');
    expect(namesOf(db, 'table')).not.toContain('logs');
    expect(namesOf(db, 'trigger')).not.toContain('trg_logs_retention');
  });

  it('drops the logs table, index and retention trigger left by older versions', async () => {
    legacySetup.run = (legacy) =>
      legacy.exec(`
        CREATE TABLE logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp INTEGER NOT NULL,
          process TEXT NOT NULL,
          level TEXT NOT NULL,
          message TEXT NOT NULL,
          context TEXT, filename TEXT, line INTEGER
        );
        CREATE INDEX idx_logs_timestamp ON logs(timestamp);
        CREATE TRIGGER trg_logs_retention AFTER INSERT ON logs BEGIN SELECT 1; END;
        INSERT INTO logs (timestamp, process, level, message) VALUES (1, 'main', 'info', 'old');
      `);

    const { default: db } = await import('./db.js');

    expect(namesOf(db, 'table')).not.toContain('logs');
    expect(namesOf(db, 'index')).not.toContain('idx_logs_timestamp');
    expect(namesOf(db, 'trigger')).not.toContain('trg_logs_retention');
    expect(namesOf(db, 'table')).toContain('servers');
  });
});

describe('servers table migration', () => {
  it('adds removed_limits to an older database and keeps the servers', async () => {
    vi.resetModules();
    legacySetup.run = (legacy) =>
      legacy.exec(`
        CREATE TABLE servers (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, host TEXT NOT NULL, protocol TEXT NOT NULL,
          port INTEGER NOT NULL, username TEXT NOT NULL DEFAULT '', password BLOB,
          auto_login INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
          export_available INTEGER, webapi_version TEXT, qb_version TEXT
        );
        INSERT INTO servers (id, name, host, protocol, port, created_at)
        VALUES ('a', 'A', 'h', 'http', 1, '');
      `);
    const { default: db } = await import('./db.js');
    legacySetup.run = null;
    expect(db.prepare('SELECT id, removed_limits FROM servers').all()).toEqual([
      { id: 'a', removed_limits: null },
    ]);
  });
});
