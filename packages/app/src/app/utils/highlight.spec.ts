import { highlightParts } from './highlight';

describe('highlightParts', () => {
  const marked = (text: string, query: string) =>
    highlightParts(text, query)
      .map((part) => (part.match ? `[${part.text}]` : part.text))
      .join('');

  it('marks every occurrence, ignoring case and keeping the text as it is', () => {
    expect(marked('Ubuntu and Kubuntu', 'uBuNtU')).toBe('[Ubuntu] and K[ubuntu]');
  });

  it('marks nothing without a query or a match', () => {
    expect(highlightParts('Ubuntu', '  ')).toEqual([{ text: 'Ubuntu', match: false }]);
    expect(highlightParts('Ubuntu', 'debian')).toEqual([{ text: 'Ubuntu', match: false }]);
    expect(highlightParts('', 'debian')).toEqual([]);
  });

  it('takes the characters of a pattern literally', () => {
    expect(marked('a.b (c) [d] axb', 'a.b')).toBe('[a.b] (c) [d] axb');
    expect(marked('C:\\data (1)', '\\data (')).toBe('C:[\\data (]1)');
  });

  it('stays in place after a character whose lower case is longer', () => {
    expect(marked('İİ ubuntu', 'ubuntu')).toBe('İİ [ubuntu]');
  });
});
