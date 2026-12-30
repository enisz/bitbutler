import { describe, expect, it } from 'vitest';
import { mergeServerData, serverDataIds } from './server-data.js';

const note = (text: string, updatedAt: number) => ({ text, updatedAt });
const merge = (local: unknown, imported: unknown) =>
  mergeServerData('TorrentNotesService', JSON.stringify(local), imported);

describe('server data', () => {
  it('names the rows of a server', () => {
    expect(serverDataIds('s1')).toEqual(['TorrentNotesService.s1']);
  });

  it('keeps the newer of two notes and those only one side has', () => {
    const local = { notes: { a: note('local', 5), b: note('local', 5), c: note('local', 1) } };
    const imported = { notes: { a: note('file', 9), b: note('file', 2), d: note('file', 1) } };
    expect(merge(local, imported)).toEqual({
      notes: { a: note('file', 9), b: note('local', 5), c: note('local', 1), d: note('file', 1) },
    });
  });

  it.each([
    ['no row', undefined],
    ['broken JSON', '{'],
    ['another type', '[]'],
    ['malformed notes', '{"notes":3}'],
  ])('takes the imported notes over %s', (_name, local) => {
    const imported = { notes: { a: note('file', 1) } };
    expect(mergeServerData('TorrentNotesService', local, imported)).toEqual(imported);
  });

  it('keeps the local notes when the file has none', () => {
    const local = { notes: { a: note('local', 1) } };
    expect(merge(local, {})).toEqual(local);
  });

  it('leaves the settings of other services as they are in the file', () => {
    expect(mergeServerData('ServerSettingsService', '{"a":1}', { b: 2 })).toEqual({ b: 2 });
  });
});
