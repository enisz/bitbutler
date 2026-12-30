import type { TranslateService } from '@ngx-translate/core';
import type { SavedFilterContent, SavedSort } from '../models/saved-filter.model';
import { CARD_SORT_KEYS } from '../models/torrent-list-grid.model';

export interface SummaryRow {
  key: string;
  label: string;
  value: string;
}

/** The dates among the columns: "newest first" says more than "descending". */
const DATE_KEYS = ['added_on', 'completion_on', 'last_activity', 'seen_complete'];

function direction({ key, desc }: SavedSort): string {
  if (DATE_KEYS.includes(key)) return desc ? 'newest' : 'oldest';
  if (key === 'name') return desc ? 'z-a' : 'a-z';
  return desc ? 'desc' : 'asc';
}

/** What a saved filter contains, in words; only what is set. */
export function summarizeFilter(
  content: SavedFilterContent,
  translate: Pick<TranslateService, 'instant'>,
): SummaryRow[] {
  const text = (key: string): string => translate.instant(key);
  const rows: SummaryRow[] = [];
  const add = (key: string, value: string) => {
    if (value) rows.push({ key, label: text(`components.saved-filter.label.${key}`), value });
  };
  const list = (keys: string[], none?: string) =>
    keys
      .map((key) =>
        none && (key === '' || key === '(none)') ? text(`pages.main.overview.none.${none}`) : key,
      )
      .join(', ');

  add('search', content.search);
  add('status', content.statusKeys.map((key) => text(`pages.main.status.${key}`)).join(', '));
  add('category', list(content.categories, 'category'));
  add('tag', list(content.tags));
  add('tracker', list(content.trackers, 'tracker'));
  add('folder', list(content.savePaths, 'folder'));
  add(
    'special',
    (content.special && text(`components.saved-filter.special.${content.special}`)) || '',
  );
  add('added', content.added ? text(`pages.main.added.${content.added}`) : '');

  const { sort } = content;
  const isCardSort = (CARD_SORT_KEYS as readonly string[]).includes(sort.key);
  const column = isCardSort ? 'pages.main.cards.sort.' : 'pages.main.grid.grid-lib.col-def.';
  add(
    'sort',
    `${text(column + sort.key)}, ${text(`components.saved-filter.direction.${direction(sort)}`)}`,
  );
  add('group', content.group ? text(`pages.main.group.${content.group}`) : '');
  return rows;
}
