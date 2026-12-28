import type { Tokens } from 'marked';
import { markedOptionsFactory } from './app.config';

describe('markedOptionsFactory', () => {
  const link = (text: string): string =>
    markedOptionsFactory().renderer!.link({
      href: 'https://github.com/enisz/bitbutler/pull/396',
      text,
      title: null,
    } as Tokens.Link) as string;

  it('puts no whitespace around the link text, so "#396: ..." keeps its colon close', () => {
    expect(link('#396')).toMatch(/>#396<\/a>$/);
  });

  it('marks pull request references for tabular digits', () => {
    expect(link('#396')).toContain('class="bb-ua-pr-ref"');
    expect(link('View all releases')).not.toContain('bb-ua-pr-ref');
  });
});
