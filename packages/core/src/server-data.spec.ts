import { describe, expect, it } from 'vitest';
import { mergeServerData, serverDataIds } from './server-data.js';

const note = (text: string, updatedAt: number) => ({ text, updatedAt });
const merge = (local: unknown, imported: unknown) =>
  mergeServerData('TorrentNotesService', JSON.stringify(local), imported);

describe('server data', () => {
  it('names the rows of a server', () => {
    expect(serverDataIds('s1')).toEqual([
      'TorrentNotesService.s1',
      'SavedFiltersService.s1',
      'LabelColorsService.s1',
    ]);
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

  it('leaves out that the notes are a copy of those on the server, so they are merged there', () => {
    const local = { notes: { a: note('local', 5) }, sharedId: 'x' };
    const imported = { notes: { b: note('file', 1) }, sharedId: 'x' };
    expect(merge(local, imported)).not.toHaveProperty('sharedId');
    expect(mergeServerData('SavedFiltersService', JSON.stringify(local), imported)).toEqual({
      filters: [],
    });
  });

  it('keeps the local notes when the file has none', () => {
    const local = { notes: { a: note('local', 1) } };
    expect(merge(local, {})).toEqual(local);
  });

  it('merges the saved filters by id and keeps their order', () => {
    const filter = (id: string, name: string, updatedAt: number) => ({ id, name, updatedAt });
    const local = { filters: [filter('a', 'local', 5), filter('b', 'local', 5)] };
    const imported = {
      filters: [filter('c', 'file', 1), filter('b', 'file', 9), filter('a', 'file', 1)],
    };
    expect(mergeServerData('SavedFiltersService', JSON.stringify(local), imported)).toEqual({
      filters: [filter('a', 'local', 5), filter('b', 'file', 9), filter('c', 'file', 1)],
    });
    expect(mergeServerData('SavedFiltersService', '{"filters":[null]}', {})).toEqual({
      filters: [],
    });
  });

  it('merges the colors of the tags and categories, the newer one wins', () => {
    const color = (name: string, updatedAt: number) => ({ color: name, updatedAt });
    const local = { colors: { tag_a: color('red', 5), tag_b: color('red', 1) } };
    const imported = { colors: { tag_a: color('blue', 1), tag_b: color('blue', 2) } };
    expect(mergeServerData('LabelColorsService', JSON.stringify(local), imported)).toEqual({
      colors: { tag_a: color('red', 5), tag_b: color('blue', 2) },
    });
  });

  it('leaves the settings of other services as they are in the file', () => {
    expect(mergeServerData('ServerSettingsService', '{"a":1}', { b: 2 })).toEqual({ b: 2 });
  });
});
