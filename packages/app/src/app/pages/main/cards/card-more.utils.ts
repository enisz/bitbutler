import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';

const SET_SAVE_PATH_ID = 'files.setSavePath';

// Only meaningful inside the grid.
const GRID_ONLY_IDS = new Set(['torrent.copyCellValue', 'row.pin']);

// Also left out of More: covered by the action bar or by tapping the card.
const MORE_REMOVED_IDS = new Set([
  ...GRID_ONLY_IDS,
  'control.start',
  'control.stop',
  'torrent.details',
  'files.remove',
]);

function idOf(entry: ContextMenuEntry): string | null {
  return 'id' in entry ? entry.id : null;
}

type Removed = (id: string) => boolean;

const removedFromMore: Removed = (id) => MORE_REMOVED_IDS.has(id) || id.startsWith('all.');

function tidyDividers(entries: ContextMenuEntry[]): ContextMenuEntry[] {
  const out: ContextMenuEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === 'divider') {
      if (out.length === 0 || out[out.length - 1].kind === 'divider') continue;
    }
    out.push(entry);
  }
  while (out.length > 0 && out[out.length - 1].kind === 'divider') out.pop();
  return out;
}

/** Pulls the set save path entry out of the (possibly nested) list. */
function extractSavePath(entries: ContextMenuEntry[]): {
  rest: ContextMenuEntry[];
  savePath: ContextMenuEntry | null;
} {
  let savePath: ContextMenuEntry | null = null;
  const rest: ContextMenuEntry[] = [];
  for (const entry of entries) {
    if (idOf(entry) === SET_SAVE_PATH_ID) {
      savePath = entry;
    } else if (entry.kind === 'submenu') {
      const inner = extractSavePath(entry.children);
      if (inner.savePath) savePath = inner.savePath;
      rest.push({ ...entry, children: inner.rest });
    } else {
      rest.push(entry);
    }
  }
  return { rest, savePath };
}

function clean(entries: ContextMenuEntry[], removed: Removed): ContextMenuEntry[] {
  const kept = entries
    .filter((entry) => {
      const id = idOf(entry);
      return id === null || !removed(id);
    })
    .map((entry) =>
      entry.kind === 'submenu' ? { ...entry, children: clean(entry.children, removed) } : entry,
    );
  return tidyDividers(kept);
}

/** The grid's context menu as the cards view shows it. */
export function withoutGridOnly(entries: ContextMenuEntry[]): ContextMenuEntry[] {
  return clean(entries, (id) => GRID_ONLY_IDS.has(id));
}

/**
 * Turns the context menu into the touch "More" list: drops entries the action bar already covers
 * or that only make sense in the grid, and puts Set Save Path first.
 */
export function buildMoreEntries(entries: ContextMenuEntry[]): ContextMenuEntry[] {
  const { rest, savePath } = extractSavePath(clean(entries, removedFromMore));
  const nonEmpty = rest.filter((entry) => entry.kind !== 'submenu' || entry.children.length > 0);
  return savePath ? [savePath, ...tidyDividers(nonEmpty)] : tidyDividers(nonEmpty);
}
