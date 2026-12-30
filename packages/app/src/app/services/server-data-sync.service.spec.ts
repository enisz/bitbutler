import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { QbClientData } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import { QbError } from '../models/qb-error.model';
import { SavedFilterContent } from '../models/saved-filter.model';
import { CLIENT_DATA_LIMIT, clientDataSize } from './client-data.service';
import { FilterService } from './filter.service';
import { LabelColorsService } from './label-colors.service';
import { QbService } from './qb.service';
import { SavedFiltersService } from './saved-filters.service';
import { ServerDataSyncService } from './server-data-sync.service';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';
import { SidebarFiltersService } from './sidebar-filters.service';
import { ToastService } from './toast.service';
import { TorrentListStateService } from './torrent-list-state.service';
import { TorrentNotesService } from './torrent-notes.service';

type Rows = Record<string, unknown>;

const content = { search: 'x' } as unknown as SavedFilterContent;
const NOTES = 'TorrentNotesService.s1';

/** The storage of qBittorrent 5.2, which all devices of a test share. */
let server: QbClientData;
let failure: QbError | null;
const requests = vi.fn();
const toast = { info: vi.fn(), danger: vi.fn() };

const answer = async <T>(name: string, value: () => T): Promise<T> => {
  requests(name);
  if (failure) throw failure;
  return structuredClone(value());
};
const clientData = {
  load: (_id: string, keys?: string[]) =>
    answer('load', () =>
      Object.fromEntries(Object.entries(server).filter(([key]) => !keys || keys.includes(key))),
    ),
  store: (_id: string, changes: QbClientData) =>
    answer('store', () => {
      const next = { ...server, ...changes };
      for (const [key, value] of Object.entries(next)) if (value === null) delete next[key];
      if (clientDataSize(next) > CLIENT_DATA_LIMIT) throw new QbError('CONFLICT', 'raw text');
      server = structuredClone(next);
    }),
};

/** Starts the app on a device with these rows, signed in to the server. */
async function device(rows: Rows) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: QbService, useValue: { clientData } },
      {
        provide: SettingsService,
        useValue: {
          get: async (id: string) => structuredClone(rows[id] ?? null),
          set: async (id: string, value: unknown) => void (rows[id] = structuredClone(value)),
        },
      },
      {
        provide: ServerStoreService,
        useValue: { currentServerId: signal('s1'), signedInServerId: signal('s1') },
      },
      { provide: FilterService, useValue: { external: signal({}), columns: signal({}) } },
      { provide: SidebarFiltersService, useValue: {} },
      { provide: TorrentListStateService, useValue: {} },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });
  const sync = TestBed.inject(ServerDataSyncService);
  TestBed.tick();
  await sync.reload();
  return {
    sync,
    notes: TestBed.inject(TorrentNotesService),
    filters: TestBed.inject(SavedFiltersService),
    colors: TestBed.inject(LabelColorsService),
  };
}

const kind = (sync: ServerDataSyncService) => sync.state()?.kind;
const names = (filters: SavedFiltersService) => filters.filters().map(({ name }) => name);

describe('ServerDataSyncService', () => {
  beforeEach(() => {
    server = { qbt_dark: true };
    failure = null;
    requests.mockClear();
    toast.info.mockClear();
    toast.danger.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks nothing of the server for a change while the data is on the device', async () => {
    const { sync, notes } = await device({});
    expect(kind(sync)).toBe('local');
    requests.mockClear();
    await notes.set('a', 'mine');
    expect(requests).not.toHaveBeenCalled();
    expect(server).toEqual({ qbt_dark: true });
  });

  it('moves the data to the server, and shows how much space it takes', async () => {
    const { sync, notes, filters } = await device({});
    await notes.set('a', 'árvíz');
    await filters.save('Movies', content);
    await sync.enable();

    expect(server['bitbutler_note_a']).toMatchObject({ text: 'árvíz' });
    expect(server['bitbutler_filters']).toMatchObject([{ name: 'Movies' }]);
    expect(kind(sync)).toBe('shared');
    const usage = sync.state()!.usage!;
    expect(usage.total).toBe(new TextEncoder().encode(JSON.stringify(server)).length);
    expect(usage.other).toBe(JSON.stringify({ qbt_dark: true }).length);
    expect(usage.notes).toBeGreaterThan(0);
    expect(usage.filters).toBeGreaterThan(0);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('keeps the colors on the server, one entry each', async () => {
    const a = await device({});
    await a.colors.set('tag', ['4K', 'HDR'], 'amber');
    await a.sync.enable();
    expect(server['bitbutler_color_tag_4K']).toMatchObject({ color: 'amber' });
    expect(a.sync.state()!.usage!.colors).toBeGreaterThan(0);

    const b = await device({});
    expect(b.colors.of('tag', 'HDR')).toBe('amber');
    await b.colors.set('tag', ['4K'], null);
    expect(server).not.toHaveProperty('bitbutler_color_tag_4K');
    expect(server).toHaveProperty('bitbutler_color_tag_HDR');
  });

  it('merges another device once and tells so', async () => {
    const a = await device({});
    await a.notes.set('same', 'older');
    await a.notes.set('a', 'from a');
    await a.filters.save('A', content);
    await a.sync.enable();

    const rows: Rows = {
      [NOTES]: {
        notes: {
          same: { text: 'newer', updatedAt: Date.now() + 1000 },
          b: { text: 'from b', updatedAt: 1 },
        },
      },
      'SavedFiltersService.s1': { filters: [{ id: 'b', name: 'B', updatedAt: 1, content }] },
    };
    const b = await device(rows);
    expect(toast.info).toHaveBeenCalledOnce();
    expect(b.notes.textOf('same')).toBe('newer');
    expect(b.notes.textOf('a')).toBe('from a');
    expect(server['bitbutler_note_b']).toMatchObject({ text: 'from b' });
    expect(server['bitbutler_note_same']).toMatchObject({ text: 'newer' });
    expect(names(b.filters)).toEqual(['A', 'B']);
    expect(server['bitbutler_filters']).toMatchObject([{ name: 'A' }, { name: 'B' }]);

    await device(rows);
    expect(toast.info).toHaveBeenCalledOnce();
  });

  it('does not bring back what another device deleted', async () => {
    const rowsA: Rows = {};
    const a = await device(rowsA);
    await a.notes.set('gone', 'x');
    await a.notes.set('stays', 'y');
    await a.sync.enable();
    const b = await device({});
    await b.notes.remove(['gone']);

    const again = await device(rowsA);
    expect([...again.notes.notes().keys()]).toEqual(['stays']);
    expect(server).not.toHaveProperty('bitbutler_note_gone');
  });

  it('does not store a note again that was deleted while the list was open', async () => {
    const { sync, notes } = await device({});
    await notes.set('gone', 'x');
    await sync.enable();
    delete server['bitbutler_note_gone'];
    // Marks the notes of missing torrents, from the copy of this device.
    await notes.prune(new Set(['other']));
    expect(server).not.toHaveProperty('bitbutler_note_gone');
    expect(notes.textOf('gone')).toBe('');
  });

  it('keeps the filters that another device saved meanwhile', async () => {
    const { sync, filters } = await device({});
    await sync.enable();
    server['bitbutler_filters'] = [{ id: 'b', name: 'B', updatedAt: 1, content }];
    await filters.save('A', content);
    expect(server['bitbutler_filters']).toMatchObject([{ name: 'B' }, { name: 'A' }]);
    expect(names(filters)).toEqual(['B', 'A']);
  });

  it('turning it off clears the server, and every device keeps its copy', async () => {
    const rowsA: Rows = {};
    const a = await device(rowsA);
    await a.notes.set('a', 'x');
    await a.sync.enable();
    const b = await device({});
    await b.sync.disable();
    expect(server).toEqual({ qbt_dark: true });
    expect(kind(b.sync)).toBe('local');
    expect(b.notes.textOf('a')).toBe('x');

    const again = await device(rowsA);
    expect(kind(again.sync)).toBe('local');
    expect(again.notes.textOf('a')).toBe('x');
    expect(rowsA[NOTES]).not.toHaveProperty('sharedId');
  });

  it('saves on the device when another one turned it off meanwhile', async () => {
    const rows: Rows = {};
    const { sync, notes } = await device(rows);
    await sync.enable();
    server = {};
    await notes.set('a', 'x');
    expect(server).toEqual({});
    expect(notes.textOf('a')).toBe('x');
    expect(rows[NOTES]).not.toHaveProperty('sharedId');
  });

  it('merges again after it was turned off and on elsewhere', async () => {
    const rows: Rows = {};
    const { sync, notes } = await device(rows);
    await notes.set('a', 'x');
    await sync.enable();
    server = { bitbutler_store: { id: 'other', version: 1 } };
    const again = await device(rows);
    expect(again.notes.textOf('a')).toBe('x');
    expect(server['bitbutler_note_a']).toMatchObject({ text: 'x' });
  });

  it('merges what was imported from a file', async () => {
    const rows: Rows = {};
    const { sync } = await device(rows);
    await sync.enable();
    // Importing writes the row without its `sharedId`.
    rows[NOTES] = { notes: { a: { text: 'imported', updatedAt: 1 } } };
    await device(rows);
    expect(server['bitbutler_note_a']).toMatchObject({ text: 'imported' });
  });

  it('a failed save changes neither side', async () => {
    const { sync, notes } = await device({});
    await notes.set('a', 'old');
    await sync.enable();
    failure = new QbError('UNREACHABLE', 'no answer');
    await expect(notes.set('a', 'new')).rejects.toThrow('no answer');
    expect(notes.textOf('a')).toBe('old');
    failure = null;
    await notes.set('a', 'new');
    expect(server['bitbutler_note_a']).toMatchObject({ text: 'new' });
  });

  it('says that the server is full, and does not turn on when the data does not fit', async () => {
    const { sync, notes } = await device({});
    await notes.set('a', 'x'.repeat(200));
    server = { other: 'x'.repeat(CLIENT_DATA_LIMIT - 250) };
    await expect(sync.enable()).rejects.toThrow('services.client-data.full');
    expect(Object.keys(server)).toEqual(['other']);
    await sync.reload();
    expect(kind(sync)).toBe('local');

    server = {};
    await sync.enable();
    server['other'] = 'x'.repeat(CLIENT_DATA_LIMIT - clientDataSize(server) - 30);
    await expect(notes.set('b', 'x'.repeat(200))).rejects.toThrow('services.client-data.full');
  });

  it('keeps the data on the device when the server has no room for the merge', async () => {
    server = {
      bitbutler_store: { id: 'i', version: 1 },
      other: 'x'.repeat(CLIENT_DATA_LIMIT - 200),
    };
    const rows: Rows = {
      [NOTES]: { notes: { a: { text: 'x'.repeat(200), updatedAt: 1 } } },
    };
    const { notes } = await device(rows);
    expect(notes.textOf('a')).toHaveLength(200);
    expect(rows[NOTES]).not.toHaveProperty('sharedId');
    expect(toast.danger).toHaveBeenCalledWith(
      'services.client-data.full',
      'services.client-data.merge-failed-title',
    );
  });

  it('works on the device with an older qBittorrent, also after a downgrade', async () => {
    const rows: Rows = {};
    const first = await device(rows);
    await first.notes.set('a', 'x');
    await first.sync.enable();
    failure = new QbError('UNSUPPORTED', 'old');
    const { sync, notes } = await device(rows);
    expect(kind(sync)).toBe('unsupported');
    await notes.set('b', 'y');
    expect([...notes.notes().keys()]).toEqual(['a', 'b']);
  });

  it('leaves the data of a newer version alone', async () => {
    server = { bitbutler_store: { id: 'i', version: 2 }, bitbutler_note_a: 'other format' };
    const before = structuredClone(server);
    const { sync, notes } = await device({});
    expect(kind(sync)).toBe('newer');
    await notes.set('a', 'x');
    await sync.enable();
    expect(server).toEqual(before);
  });

  it('keeps what it knew when a later look fails', async () => {
    const { sync } = await device({});
    failure = new QbError('UNREACHABLE', 'no answer');
    await sync.reload();
    expect(kind(sync)).toBe('local');
    expect(kind((await device({})).sync)).toBe('failed');
  });

  it('clears what an interrupted switch left on the server', async () => {
    server = { bitbutler_note_old: { text: 'left', updatedAt: 1 } };
    const { sync, notes } = await device({});
    await sync.enable();
    expect(server).not.toHaveProperty('bitbutler_note_old');
    expect(notes.notes().size).toBe(0);
  });
});
