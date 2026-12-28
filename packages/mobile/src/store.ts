import type { ServerRecord } from '@bitbutler/shared';
import type { PreferencesPlugin } from '@capacitor/preferences';

const KEY = 'database';
const UNREADABLE_KEY = 'database.unreadable';

export type PreferencesStorage = Pick<PreferencesPlugin, 'get' | 'set'>;

/** `ServerRecord` as it is stored; the password is not part of it. */
export type StoredServer = ServerRecord;

export interface Database {
  version: 1;
  servers: StoredServer[];
  /** JSON text by settings id, as in the desktop's settings table. */
  settings: Record<string, string>;
}

/**
 * The servers and settings of the phone: one JSON document, kept in memory because the core reads
 * servers synchronously, and written as a whole, so a change is stored completely or not at all.
 */
export class MobileStore {
  private lastWrite: Promise<void> = Promise.resolve();
  private lastResult: Promise<void> = Promise.resolve();
  private stored: Database;

  private constructor(
    private readonly preferences: PreferencesStorage,
    private current: Database,
  ) {
    this.stored = current;
  }

  static async open(preferences: PreferencesStorage): Promise<MobileStore> {
    const { value } = await preferences.get({ key: KEY });
    let data: Database = { version: 1, servers: [], settings: {} };
    if (value !== null) {
      try {
        data = parseDatabase(value);
      } catch (error) {
        console.error('[BitButler][store] The stored data is unreadable, starting empty.', error);
        await preferences.set({ key: UNREADABLE_KEY, value });
      }
    }
    return new MobileStore(preferences, data);
  }

  get data(): Readonly<Database> {
    return this.current;
  }

  /**
   * Changes the data in memory at once and resolves when it is stored. Rejects when it could not be
   * stored, and then the change is always taken back.
   */
  async update(change: (data: Database) => void): Promise<void> {
    const next = structuredClone(this.current);
    change(next);
    this.current = next;

    const value = JSON.stringify(next);
    const write = this.lastWrite.then(async () => {
      await this.preferences.set({ key: KEY, value });
      this.stored = next;
    });
    // The next write waits for this one, whether it succeeds or not.
    this.lastWrite = write.catch(() => undefined);

    const result = write.catch((error: unknown) => {
      // A newer change contains this one, so its write decides about both.
      if (this.current !== next) return this.lastResult;
      this.current = this.stored;
      throw error;
    });
    this.lastResult = result;
    return result;
  }
}

function parseDatabase(text: string): Database {
  const data = JSON.parse(text) as Partial<Database> | null;
  if (!Array.isArray(data?.servers) || typeof data.settings !== 'object' || !data.settings) {
    throw new Error('Not a BitButler database.');
  }
  return { version: 1, servers: data.servers, settings: data.settings };
}
