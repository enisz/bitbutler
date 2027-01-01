import type { RssArticle, RssFeed } from '../models/rss.model';
import {
  applyWatch,
  episodeOf,
  flattenItems,
  htmlToText,
  initials,
  parseEpisodeFilter,
  parseRegex,
  renamedPath,
  skipReason,
  suggestWords,
  toEpisodeFilter,
  toWatch,
  torrentUrlOf,
  watchMatcher,
  wordMatcher,
} from './rss';

describe('rss', () => {
  it('lists the feeds of every folder, and the newest article first', () => {
    const { feeds, articles } = flattenItems({
      Linux: {
        'https://d.example/rss': {
          uid: '1',
          url: 'https://d.example/rss',
          title: 'Debian',
          hasError: true,
          articles: [
            { id: 'a', title: ' Old ', date: '01 Dec 2026 10:00:00 +0000', isRead: true },
            { id: 'b', title: 'New', date: '02 Dec 2026 10:00:00 +0000' },
            { id: 'c', title: '' },
          ],
        },
      },
      Arch: { uid: '2', url: 'https://a.example/rss', title: 'Ignored' },
    });
    expect(feeds.map((f) => [f.path, f.name, f.hasError])).toEqual([
      ['Arch', 'Arch', false],
      ['Linux\\https://d.example/rss', 'Debian', true],
    ]);
    expect(articles.map((a) => [a.title, a.isRead, a.feed.name])).toEqual([
      ['New', false, 'Debian'],
      ['Old', true, 'Debian'],
    ]);
  });

  it.each([
    ['magnet:?xt=urn:btih:1', 'https://a.example/1', true],
    ['https://a.example/1.torrent', 'https://a.example/1', true],
    ['https://a.example/get/1', 'https://a.example/1', true],
    ['https://a.example/1.torrent', 'https://a.example/1.torrent', true],
    ['https://a.example/download.php?id=1', 'https://a.example/download.php?id=1', true],
    ['https://a.example/news/1', 'https://a.example/news/1', false],
    ['https://download.example/news/1', 'https://download.example/news/1', false],
    ['javascript:alert(1)', 'https://a.example/1', false],
    ['', 'https://a.example/1', false],
  ])('torrent %s with link %s: %s', (torrentURL, link, has) => {
    expect(torrentUrlOf({ torrentURL, link })).toBe(has ? torrentURL : null);
  });

  it('keeps only links that a browser may open', () => {
    const { articles } = flattenItems({
      A: { uid: '1', url: 'u', articles: [{ id: '1', title: 'x', link: 'javascript:alert(1)' }] },
    });
    expect(articles[0].link).toBeNull();
  });

  it('shows only the text of a description', () => {
    expect(htmlToText('<p>One<br>two</p><script>x</script><img src=x onerror=y>3 &amp; 4')).toBe(
      'One\ntwo\n3 & 4',
    );
  });

  it('renames a feed in its folder', () => {
    expect(renamedPath('Linux\\Old', ' New\\er ')).toBe('Linux\\New/er');
    expect(renamedPath('Old', 'New')).toBe('New');
  });

  it.each([
    ['debian netinst', 'debian-13-amd64-NETINST.iso', true],
    ['debian netinst', 'debian-13-amd64-dvd.iso', false],
    ['x265 | hevc', 'Show HEVC', true],
    ['a?d64', 'debian-amd64', true],
    ['deb*iso', 'debian-13.iso', true],
    ['13.3', 'debian-1303', false],
    ['s0[12]', 'Show.S02', true],
    ['s0[!12]', 'Show.S02', false],
    ['c++', 'learn c++', true],
    ['', 'anything', true],
  ])('"%s" in "%s": %s', (words, title, fits) => {
    expect(wordMatcher(words)(title)).toBe(fits);
  });

  it('reads regular expressions, and a wrong one fits nothing', () => {
    expect(wordMatcher('^show.*s\\d+', true)('Show S01')).toBe(true);
    expect(wordMatcher('(', true)('(')).toBe(false);
  });

  it('matches a watch by its feeds and words, and only what can be downloaded', () => {
    const article = (title: string, url = 'u1', torrentUrl: string | null = 'magnet:?') =>
      ({ title, torrentUrl, feed: { url } as RssFeed }) as RssArticle;
    const fits = watchMatcher({
      mustContain: 'debian',
      mustNotContain: 'arm64 | i386',
      useRegex: false,
      episodeFilter: '',
      feeds: ['u1'],
    });
    expect(fits(article('debian amd64'))).toBe(true);
    expect(fits(article('debian i386'))).toBe(false);
    expect(fits(article('debian amd64', 'u2'))).toBe(false);
    expect(fits(article('debian amd64', 'u1', null))).toBe(false);
  });

  describe('applyWatch', () => {
    const fields = {
      name: 'R',
      mustContain: ' x265 | | ',
      mustNotContain: '|',
      feeds: ['u1'],
      category: 'tv',
      stopped: true,
      useRegex: false,
      episodeFilter: '',
      onceOnly: false,
      pauseDays: 0,
    };

    it('writes a new rule for old and new servers, without empty alternatives', () => {
      expect(applyWatch(null, fields)).toEqual({
        enabled: true,
        mustContain: 'x265',
        mustNotContain: '',
        useRegex: false,
        episodeFilter: '',
        smartFilter: false,
        ignoreDays: 0,
        affectedFeeds: ['u1'],
        assignedCategory: 'tv',
        addPaused: true,
        torrentParams: { category: 'tv', stopped: true },
      });
      expect(applyWatch(null, { ...fields, stopped: false })).toMatchObject({
        addPaused: false,
        torrentParams: { stopped: false },
      });
    });

    it('keeps the conditions that are not edited here', () => {
      const rule = {
        enabled: false,
        priority: 5,
        previouslyMatchedEpisodes: ['1x1'],
        torrentParams: { category: 'old', tags: ['a'], save_path: '/x' },
      };
      const next = applyWatch(rule, { ...fields, stopped: false });
      expect(next).toMatchObject({
        enabled: false,
        priority: 5,
        previouslyMatchedEpisodes: ['1x1'],
        torrentParams: { category: 'tv', tags: ['a'], save_path: '/x' },
      });
      // Left to the setting of the server, as before.
      expect(next.torrentParams).not.toHaveProperty('stopped');
      expect(next).not.toHaveProperty('addPaused');
    });

    it('gives a rule of an old server no params, which would hide its save path', () => {
      const next = applyWatch({ savePath: '/x', assignedCategory: 'a' }, fields);
      expect(next).not.toHaveProperty('torrentParams');
      expect(next).toMatchObject({ savePath: '/x', assignedCategory: 'tv', addPaused: true });
    });

    it('leaves a regular expression as it was typed', () => {
      const next = applyWatch(null, { ...fields, useRegex: true, mustContain: '(a|b| )' });
      expect(next.mustContain).toBe('(a|b| )');
    });
  });

  it.each([
    ['2x5;', 'Show S02E05 1080p', true],
    ['2x5;', 'Show.2x05.720p', true],
    ['2x05;', 'Show s2e5', true],
    ['2x5;', 'Show S02E15', false],
    ['2x5;', 'Show S02E051', false],
    ['2x5;', 'Show S12E05', false],
    // A mistake of the server: it downloads these too.
    ['2x5;', 'Show S22E05', true],
    ['2x5;', 'Show S25E05', true],
    ['2x1;8-10;', 'Show S02E09', true],
    ['2x1;8-10;', 'Show S03E09', false],
    ['2x1;8-10;', 'Show S02E11', false],
    ['2x5-;', 'Show S02E04', false],
    ['2x5-;', 'Show S02E05', true],
    ['2x5-;', 'Show S03E01', true],
    ['2x5-;', 'Show S01E09', false],
    ['2x10-8;', 'Show S02E09', false],
    ['2x0-9999;', 'Show 2x07', true],
    ['2x0-9999;', 'Show 1080p', false],
    // Without the last semicolon qBittorrent takes nothing.
    ['2x5', 'Show S02E05', false],
  ])('the episodes "%s" in "%s": %s', (episodeFilter, title, fits) => {
    const watch = { mustContain: '', mustNotContain: '', useRegex: false, feeds: ['u1'] };
    const article = { title, torrentUrl: 'magnet:?', feed: { url: 'u1' } } as RssArticle;
    expect(watchMatcher({ ...watch, episodeFilter })(article)).toBe(fits);
  });

  it.each([
    ['2', '5-', '2x5-;'],
    ['02', ' 1, 3 ; 8 - 10 ', '2x1;3;8-10;'],
    ['2', '', '2x0-9999;'],
    ['', '', ''],
    ['', '5', null],
    ['x', '5', null],
    ['2', '5a', null],
    ['2', '9-3', null],
  ])('writes season "%s", episodes "%s" as %s', (season, episodes, filter) => {
    expect(toEpisodeFilter({ season, episodes })).toBe(filter);
  });

  it('reads the filter back into the fields', () => {
    expect(parseEpisodeFilter('2x1;3;8-10;')).toEqual({ season: '2', episodes: '1, 3, 8-10' });
    expect(parseEpisodeFilter('2x0-9999;')).toEqual({ season: '2', episodes: '' });
    expect(parseEpisodeFilter('2x5')).toBeNull();
  });

  it.each([
    ['Show.S02E05.720p', '2x5'],
    ['Show 02x05', '2x5'],
    ['Show_2026.01.02_x', '2026.01.02'],
    ['Movie 1080p', null],
  ])('names the episode in "%s"', (title, episode) => {
    expect(episodeOf(title)).toBe(episode);
  });

  it('knows why the server leaves out an article', () => {
    const article = (title: string, rest = {}) =>
      ({ title, isRead: false, date: new Date('2026-01-05'), ...rest }) as RssArticle;
    const history = { onceOnly: true, episodes: ['2x5'], pauseDays: 0, lastMatch: null };
    expect(skipReason(article('Show S02E05'), history)).toBe('episode');
    expect(skipReason(article('Show S02E05 REPACK'), history)).toBeNull();
    const repacked = { ...history, episodes: ['2x5', '2x5-REPACK'] };
    expect(skipReason(article('Show S02E05 Repack'), repacked)).toBe('episode');
    expect(skipReason(article('Show S02E05 PROPER'), repacked)).toBeNull();
    expect(skipReason(article('Show S02E05'), { ...history, onceOnly: false })).toBeNull();
    expect(skipReason(article('Show S02E06'), history)).toBeNull();
    expect(skipReason(article('Show S02E06', { isRead: true }), history)).toBe('read');
    const paused = { ...history, pauseDays: 3, lastMatch: new Date('2026-01-03') };
    expect(skipReason(article('Show S02E06'), paused)).toBe('pause');
    expect(skipReason(article('Show S02E06'), { ...paused, pauseDays: 2 })).toBeNull();
  });

  it('reads a pattern that ignores the case in the way of the server', () => {
    expect(parseRegex('(?i)show')?.test('SHOW')).toBe(true);
    expect(parseRegex('(')).toBeNull();
    for (const pattern of ['\\p{Cyrillic}', '\\Qa.b\\E', '[[:alpha:]]']) {
      expect(parseRegex(pattern)).toBeNull();
    }
    expect(parseRegex('a\\\\path')?.test('a\\path')).toBe(true);
  });

  // What qBittorrent 5.1.4 answered for these.
  it.each([
    ['[group', '[Group] Show', false],
    ['x[', 'x[1]', false],
    ['[group]', 'xyz u', true],
    ['a[^b]', 'ab', false],
    ['a[^b]', 'ac', true],
    ['a[!b]', 'ac', true],
    ['a[]x]', 'a]', true],
    ['1080p]', '[1080p]', true],
  ])('reads the brackets in "%s" for "%s" as the server does', (words, title, fits) => {
    expect(wordMatcher(words)(title)).toBe(fits);
  });

  it.each([
    ['nCore RSS', 'NC'],
    ['Debian kiadások', 'DK'],
    ['Új csatorna', 'ÚC'],
    ['https://www.example.org/rss', 'EO'],
    ['RSS', 'RS'],
    ['***', '?'],
  ])('shortens "%s" to %s', (name, short) => {
    expect(initials(name)).toBe(short);
  });

  it('reads the category and the start from the newer fields first', () => {
    const rule = { assignedCategory: 'a', addPaused: true, torrentParams: { category: 'b' } };
    expect(toWatch('R', rule)).toMatchObject({ category: 'b', stopped: false, enabled: true });
    expect(toWatch('R', { assignedCategory: 'a', addPaused: true })).toMatchObject({
      category: 'a',
      stopped: true,
    });
  });

  it.each([
    ['debian-13.3.0-amd64-netinst.iso', 'debian amd64 netinst'],
    ['[Group] Some.Show.S02E05.The.End.1080p.WEB.x265-GRP', 'Some Show 1080p'],
    ['Show 3x07 720p', 'Show 720p'],
    ['2026', '2026'],
  ])('suggests words for "%s"', (title, words) => {
    expect(suggestWords(title)).toBe(words);
  });
});
