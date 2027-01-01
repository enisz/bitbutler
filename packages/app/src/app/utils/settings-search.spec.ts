import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  findSettings,
  findWordsOnPage,
  foldText,
  highlightWords,
  readSettings,
  searchWords,
} from './settings-search';

const page = (html: string): HTMLElement => {
  const element = document.createElement('div');
  element.innerHTML = html;
  return element;
};
const row = (name: string, sub = '', rest = ''): string =>
  `<div class="bb-option"><div class="bb-option__text"><span class="bb-option__label">${name}</span>
   <span class="bb-option__sub">${sub}</span></div>${rest}</div>`;
const card = (title: string, body: string): string =>
  `<app-bb-section-card><h3 class="bb-section-card__title">${title}</h3>${body}</app-bb-section-card>`;

describe('settings search', () => {
  const search = (html: string, query: string, paneName = 'Pane') =>
    findSettings(readSettings(page(html), paneName), searchWords(query), paneName).map(
      ({ setting, byName }) => (byName ? setting.name : `(${setting.name})`),
    );

  it('ignores accents and case, and keeps the length of the text', () => {
    expect(foldText('Sávszélesség ŐŰ')).toBe('savszelesseg ou');
    for (const text of ['İstanbul', '한국', 'e\u0301', '🎩 ß']) {
      expect(foldText(text)).toHaveLength(text.length);
    }
  });

  it('marks the original text, with words that overlap as one', () => {
    expect(highlightWords('Sávszélesség', searchWords('szeles SZELESSEG'))).toEqual([
      { text: 'Sáv', match: false },
      { text: 'szélesség', match: true },
    ]);
    expect(highlightWords('Port', [])).toEqual([{ text: 'Port', match: false }]);
  });

  it('wants every word, in any order, with the pane and the section counting too', () => {
    const html = card('Limits', row('Upload slots') + row('Connections'));
    expect(search(html, 'slots upload')).toEqual(['Upload slots']);
    expect(search(html, 'limits upload')).toEqual(['Upload slots']);
    expect(search(html, 'pane connections')).toEqual(['Connections']);
    expect(search(html, 'upload nothing')).toEqual([]);
  });

  it('puts what matches only by its explanation or choices last', () => {
    const html = card(
      'Other',
      row('Type', 'Not for the connection of the app') +
        row('Mode', '', '<label>Encrypted connection</label>') +
        row('Connections'),
    );
    expect(search(html, 'connection')).toEqual(['Connections', '(Type)', '(Mode)']);
  });

  it('takes a section for what has no row of its own', () => {
    expect(search(card('Theme', '<label>Aurora</label>'), 'aurora')).toEqual(['(Theme)']);
    expect(search(card('Theme', '<label>Aurora</label>'), 'theme')).toEqual(['Theme']);
    const unnamed = '<div class="bb-option"><label>magyar</label></div>';
    expect(search(card('Language', unnamed), 'magyar')).toEqual(['(Language)']);
  });

  it('leaves out a section that repeats its pane or its settings', () => {
    const html = card('Connections', row('Connections in all'));
    expect(search(html, 'connections')).toEqual(['Connections in all']);
    expect(search(card('Polling', row('Interval')), 'polling', 'Polling')).toEqual([]);
  });

  it('reads no values', () => {
    const html = card(
      'Polling',
      `<div class="bb-option"><span class="bb-option__label">
         <span class="bb-option__label-text">Interval</span><span>2 s</span></span>
         <ng-select>Chosen</ng-select><textarea>Typed</textarea></div>
       <div data-search-skip>Release notes</div>`,
    );
    expect(search(html, 'interval')).toEqual(['Interval']);
    for (const value of ['chosen', 'typed', 'notes']) expect(search(html, value)).toEqual([]);
  });

  it('finds the places of the words on the page', () => {
    const ranges = findWordsOnPage(page('<p>Új port, <b>PORT</b></p><svg>port</svg>'), ['port']);
    expect(ranges.map(String)).toEqual(['port', 'PORT']);
  });
});

/** The search reads the page, so a setting outside of this markup would not be found. */
describe('templates of the settings', () => {
  const pages = [join('src', 'app', 'pages'), join('packages', 'app', 'src', 'app', 'pages')].find(
    (path) => existsSync(path),
  )!;
  const templates = ['settings', 'qb-settings'].flatMap((folder) =>
    readdirSync(join(pages, folder), { recursive: true, encoding: 'utf8' })
      // The log shows entries, which are not settings.
      .filter((file) => file.endsWith('.html') && !file.startsWith('server-log'))
      .map((file) => join(pages, folder, file)),
  );

  it('are there', () => expect(templates.length).toBeGreaterThan(15));

  it.each(templates)('%s has its controls in section cards', (path) => {
    const root = new DOMParser().parseFromString(readFileSync(path, 'utf8'), 'text/html');
    const text = (element: Element) => element.outerHTML.slice(0, 120);

    const controls = [...root.querySelectorAll('[formControlName], [\\[formControl\\]]')];
    expect(controls.filter((it) => !it.closest('app-bb-section-card')).map(text)).toEqual([]);
  });
});
