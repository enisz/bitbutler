import { HighlightPart } from './highlight';

/**
 * A setting as the page shows it. The panes stay mounted, so their text can be read from the page
 * and no list of settings has to be kept next to the templates.
 */
export interface PageSetting {
  element: HTMLElement;
  name: string;
  /** The explanation, the choices and whatever else the row says. */
  texts: string[];
  /** The pane and the section it is in: they count, but not without a word in the setting. */
  context: string;
  /** A section card, which stands for what has no row of its own in it. */
  section: boolean;
}

export interface SettingMatch {
  setting: PageSetting;
  /** False when only the explanation or the choices have the words. */
  byName: boolean;
}

const ROW = '.bb-option';
const ROW_NAME = '.bb-option__label';
const ROW_NAME_TEXT = '.bb-option__label-text';
const CARD = 'app-bb-section-card';
const CARD_TITLE = '.bb-section-card__title';
/** What the user entered or chose, and what is not about the settings (the release notes). */
const SKIPPED = 'ng-select, select, input, textarea, svg, [data-search-skip]';

/**
 * Lower case without accents. The length of the text stays, so that a place found in it is the
 * same place in the original.
 */
export function foldText(text: string): string {
  return Array.from(text, (char) => {
    const folded = char.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    return folded.length === char.length ? folded : char;
  }).join('');
}

/** The words of a search, folded, each of them once. */
export function searchWords(query: string): string[] {
  return [...new Set(foldText(query).split(/\s+/).filter(Boolean))];
}

export function matchesAllWords(text: string, words: readonly string[]): boolean {
  const folded = foldText(text);
  return words.every((word) => folded.includes(word));
}

/** Where the words are in the text, in order and without overlaps. */
export function wordRanges(text: string, words: readonly string[]): [number, number][] {
  const folded = foldText(text);
  const found: [number, number][] = [];
  for (const word of words) {
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) {
      found.push([at, at + word.length]);
    }
  }
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const merged: [number, number][] = [];
  for (const [start, end] of found) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export function highlightWords(text: string, words: readonly string[]): HighlightPart[] {
  const parts: HighlightPart[] = [];
  let from = 0;
  for (const [start, end] of wordRanges(text, words)) {
    parts.push({ text: text.slice(from, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    from = end;
  }
  parts.push({ text: text.slice(from), match: false });
  return parts.filter((part) => part.text);
}

/** The text nodes in `root`, without what the search does not read and what `except` tells. */
function textNodes(root: Element, except?: (element: Element) => boolean): Text[] {
  const nodes: Text[] = [];
  const walk = (node: Node): void => {
    if (node instanceof Text) {
      if (node.data.trim()) nodes.push(node);
    } else if (node instanceof Element) {
      if (node.matches(SKIPPED) || except?.(node)) return;
      node.childNodes.forEach(walk);
    }
  };
  walk(root);
  return nodes;
}

const oneLine = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim();
const textsOf = (root: Element, except: (element: Element) => boolean): string[] =>
  textNodes(root, except).map((node) => oneLine(node.data));

/** The settings of a pane, in order, hidden or not. */
export function readSettings(pane: Element, paneName: string): PageSetting[] {
  return [...pane.querySelectorAll<HTMLElement>(CARD)].flatMap((card) => {
    const title = oneLine(card.querySelector(CARD_TITLE)?.textContent);
    const rows = [...card.querySelectorAll<HTMLElement>(ROW)].flatMap((row) => {
      const label = row.querySelector(ROW_NAME);
      if (!label || row.parentElement?.closest(ROW)) return [];
      return {
        element: row,
        name: oneLine((label.querySelector(ROW_NAME_TEXT) ?? label).textContent),
        texts: textsOf(row, (element) => element.matches(ROW_NAME)),
        context: `${paneName} ${title}`,
        section: false,
      };
    });
    // A row without a name belongs to its section, like the choices of the language.
    const named = new Set<Element>(rows.map(({ element }) => element));
    const section = {
      element: card,
      name: title,
      texts: textsOf(card, (element) => named.has(element) || element.matches(CARD_TITLE)),
      context: paneName,
      section: true,
    };
    return [section, ...rows];
  });
}

/** The settings with every word, those first that have one in their name. */
export function findSettings(
  settings: readonly PageSetting[],
  words: readonly string[],
  paneName: string,
): SettingMatch[] {
  const matches = settings.flatMap((setting) => {
    const name = foldText(setting.name);
    const own = `${name} ${foldText(setting.texts.join(' '))}`;
    if (!words.some((word) => own.includes(word))) return [];
    if (!matchesAllWords(`${own} ${setting.context}`, words)) return [];
    return { setting, byName: words.some((word) => name.includes(word)) };
  });

  // A section whose title says what its pane or one of its own settings in the list already says.
  const repeats = ({ setting, byName }: SettingMatch): boolean =>
    setting.section &&
    byName &&
    (setting.name === paneName ||
      matches.some(
        (other) => !other.setting.section && setting.element.contains(other.setting.element),
      ));

  return matches
    .filter((match) => !repeats(match))
    .sort((a, b) => Number(b.byName) - Number(a.byName));
}

/** The places of the words in what `root` shows, to mark them without changing the page. */
export function findWordsOnPage(root: Element, words: readonly string[]): Range[] {
  return textNodes(root).flatMap((node) =>
    wordRanges(node.data, words).map(([start, end]) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      return range;
    }),
  );
}
