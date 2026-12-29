import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import { Torrent } from '../../../../../models/torrent.model';
import { highlightParts } from '../../../../../utils/highlight';

/** What the torrent list gives its cells. */
export interface TorrentGridContext {
  getSearch: () => string;
}

function renderHighlight(params: ICellRendererParams<Torrent, string>): HTMLElement {
  const element = document.createElement('span');
  element.className = 'bb-highlight-cell';
  const search = (params.context as TorrentGridContext).getSearch();
  for (const part of highlightParts(params.value ?? '', search)) {
    if (part.match) {
      const mark = document.createElement('mark');
      mark.className = 'bb-highlight';
      mark.textContent = part.text;
      element.append(mark);
    } else {
      element.append(part.text);
    }
  }
  // The grid cannot tell whether a cell of ours is cut off, and would show the tooltip always.
  if (params.value) {
    params.setTooltip(params.value, () => element.scrollWidth > element.clientWidth);
  }
  return element;
}

/** Marks the search in a cell. Without a search the cell is the grid's own, which is cheaper. */
export const highlightSelector: ColDef<Torrent>['cellRendererSelector'] = (params) =>
  (params.context as TorrentGridContext | undefined)?.getSearch()
    ? { component: renderHighlight }
    : undefined;

/** The columns the search looks at. */
export const SEARCHED_COLUMNS = ['name', 'save_path', 'tracker'];
