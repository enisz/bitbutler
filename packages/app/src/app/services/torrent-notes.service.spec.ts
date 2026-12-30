import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NOTE_KEEP_MS, TorrentNotes } from '../models/torrent-notes.model';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';
import { TorrentNotesService } from './torrent-notes.service';

describe('TorrentNotesService', () => {
  let service: TorrentNotesService;
  let rows: Record<string, TorrentNotes>;
  const currentServerId = signal<string | null>('s1');
  const set = vi.fn();

  const stored = (id = 's1') => rows[`TorrentNotesService.${id}`]?.notes ?? {};
  const loaded = async () => {
    TestBed.tick();
    await service.remove([]);
  };

  beforeEach(async () => {
    rows = { 'TorrentNotesService.s2': { notes: { b: { text: 'second', updatedAt: 1 } } } };
    currentServerId.set('s1');
    set.mockReset().mockImplementation(async (id: string, value: TorrentNotes) => {
      rows[id] = structuredClone(value);
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SettingsService,
          useValue: { get: async (id: string) => structuredClone(rows[id] ?? null), set },
        },
        { provide: ServerStoreService, useValue: { currentServerId } },
      ],
    });
    service = TestBed.inject(TorrentNotesService);
    await loaded();
  });

  it('stores a trimmed note for the current server', async () => {
    await service.set('a', '  keep it ');
    expect(service.textOf('a')).toBe('keep it');
    expect(stored()['a']).toEqual({ text: 'keep it', updatedAt: expect.any(Number) });
    expect(stored('s2')).toEqual({ b: { text: 'second', updatedAt: 1 } });
  });

  it('deletes a note that is emptied', async () => {
    await service.set('a', 'x');
    await service.set('a', '   ');
    expect(service.notes().size).toBe(0);
    expect(stored()).toEqual({});
  });

  it('cuts a text that is too long', async () => {
    await service.set('a', 'x'.repeat(1200));
    expect(service.textOf('a')).toHaveLength(1000);
  });

  it('does not write an unchanged note', async () => {
    await service.set('a', 'x');
    set.mockClear();
    await service.set('a', 'x ');
    expect(set).not.toHaveBeenCalled();
  });

  it('keeps both of two changes made at the same time', async () => {
    await Promise.all([service.set('a', 'one'), service.set('c', 'two')]);
    expect(Object.keys(stored())).toEqual(['a', 'c']);
  });

  it('shows the notes of the server that is switched to', async () => {
    await service.set('a', 'x');
    currentServerId.set('s2');
    expect(service.notes().size).toBe(0);
    await loaded();
    expect(service.textOf('b')).toBe('second');
    expect(service.textOf('a')).toBe('');
  });

  it('saves a change on the server it was made on, also when another is selected meanwhile', async () => {
    const saving = service.set('a', 'first');
    currentServerId.set('s2');
    await saving;
    await loaded();
    expect(stored()['a'].text).toBe('first');
    expect(stored('s2')).not.toHaveProperty('a');
    expect(service.textOf('a')).toBe('');
  });

  it('goes on after a failed save', async () => {
    set.mockRejectedValueOnce(new Error('disk full'));
    await expect(service.set('a', 'x')).rejects.toThrow('disk full');
    expect(service.textOf('a')).toBe('');
    await service.set('a', 'y');
    expect(service.textOf('a')).toBe('y');
  });

  it('ignores a malformed row', async () => {
    rows['TorrentNotesService.s2'] = { notes: { b: null } } as unknown as TorrentNotes;
    currentServerId.set('s2');
    await loaded();
    expect(service.notes().size).toBe(0);
  });

  describe('prune', () => {
    beforeEach(() => service.set('a', 'x'));

    it('keeps the note of a missing torrent for 30 days', async () => {
      await service.prune(new Set(['z']), 's1', 1000);
      await service.prune(new Set(['z']), 's1', 1000 + NOTE_KEEP_MS - 1);
      expect(service.textOf('a')).toBe('x');
      await service.prune(new Set(['z']), 's1', 1000 + NOTE_KEEP_MS);
      expect(service.textOf('a')).toBe('');
    });

    it('starts again when the torrent was back', async () => {
      await service.prune(new Set(['z']), 's1', 1000);
      await service.prune(new Set(['a']), 's1', 2000);
      expect(stored()['a']).not.toHaveProperty('missingSince');
      await service.prune(new Set(['z']), 's1', 1000 + NOTE_KEEP_MS);
      expect(service.textOf('a')).toBe('x');
    });

    it('does nothing for an empty list', async () => {
      await service.prune(new Set(), 's1', 1000);
      expect(stored()['a']).not.toHaveProperty('missingSince');
    });
  });
});
