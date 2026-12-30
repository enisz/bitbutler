import { SavedFilterContent } from '../models/saved-filter.model';
import { summarizeFilter } from './saved-filter-summary';

const content = (patch: Partial<SavedFilterContent>): SavedFilterContent => ({
  search: '',
  statusKeys: [],
  trackers: [],
  savePaths: [],
  categories: [],
  tags: [],
  special: null,
  added: null,
  sort: { key: 'added_on', desc: true },
  group: null,
  ...patch,
});
const translate = { instant: ((key: string) => key.split('.').slice(-2).join('.')) as never };
const summary = (patch: Partial<SavedFilterContent>) =>
  summarizeFilter(content(patch), translate).map(({ key, value }) => [key, value]);

describe('summarizeFilter', () => {
  it('lists only what is set', () => {
    expect(summary({})).toEqual([['sort', 'sort.added_on, direction.newest']]);
  });

  it('puts every filter into words', () => {
    expect(
      summary({
        search: 'ubuntu',
        statusKeys: ['errored', 'stopped'],
        categories: ['Films', ''],
        tags: ['4K'],
        trackers: ['(none)'],
        savePaths: ['/data'],
        special: 'idle',
        added: '7d',
      }).slice(0, -1),
    ).toEqual([
      ['search', 'ubuntu'],
      ['status', 'status.errored, status.stopped'],
      ['category', 'Films, none.category'],
      ['tag', '4K'],
      ['tracker', 'none.tracker'],
      ['folder', '/data'],
      ['special', 'special.idle'],
      ['added', 'added.7d'],
    ]);
  });

  it('names the grouping last', () => {
    expect(summary({ group: 'tag' }).at(-1)).toEqual(['group', 'group.tag']);
  });

  it.each([
    [{ key: 'last_activity', desc: false }, 'sort.last_activity, direction.oldest'],
    [{ key: 'name', desc: false }, 'sort.name, direction.a-z'],
    [{ key: 'name', desc: true }, 'sort.name, direction.z-a'],
    [{ key: 'size', desc: true }, 'sort.size, direction.desc'],
    [{ key: 'eta', desc: false }, 'col-def.eta, direction.asc'],
  ])('sort %o', (sort, expected) => {
    expect(summary({ sort })).toEqual([['sort', expected]]);
  });
});
