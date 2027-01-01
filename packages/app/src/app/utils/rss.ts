import type {
  QbRssArticle,
  QbRssFeed,
  QbRssItems,
  QbRssRule,
  RssArticle,
  RssFeed,
  RssWatch,
  RssWatchFields,
} from '../models/rss.model';

const PATH_SEPARATOR = '\\';

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Descriptions come from strangers, so only their text is ever shown. */
export function htmlToText(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr)>/gi, '\n');
  const body = new DOMParser().parseFromString(withBreaks, 'text/html').body;
  body.querySelectorAll('script, style').forEach((element) => element.remove());
  return (body.textContent ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const looksLikeDownload = (url: string): boolean =>
  /\.torrent$/i.test(url.split(/[?#]/)[0]) ||
  /download|passkey|authkey|torrent_pass|\bdl\b/i.test(url.replace(/^https?:\/\/[^/]*/i, ''));

/**
 * qBittorrent repeats the link as the torrent when the feed names none, and then it is mostly a
 * page. Some sites do give the torrent itself as the link, which only its address tells.
 */
export function torrentUrlOf(article: QbRssArticle): string | null {
  const url = text(article.torrentURL);
  if (/^magnet:\?/i.test(url)) return url;
  if (!/^https?:\/\//i.test(url)) return null;
  return url !== text(article.link) || looksLikeDownload(url) ? url : null;
}

function toArticle(raw: QbRssArticle, feed: RssFeed): RssArticle | null {
  const id = text(raw.id);
  const title = text(raw.title);
  if (!id || !title) return null;
  const date = new Date(text(raw.date));
  const link = text(raw.link);
  return {
    key: `${feed.path}\n${id}`,
    id: raw.id as string,
    feed,
    title,
    date: Number.isNaN(date.getTime()) ? null : date,
    link: /^https?:\/\//i.test(link) ? link : null,
    description: typeof raw.description === 'string' ? raw.description : '',
    isRead: raw.isRead === true,
    torrentUrl: torrentUrlOf(raw),
  };
}

const isFeed = (node: QbRssFeed | QbRssItems): node is QbRssFeed =>
  typeof (node as QbRssFeed).uid === 'string';

/** The feeds of every folder in one list by name, and their articles, the newest first. */
export function flattenItems(items: QbRssItems): { feeds: RssFeed[]; articles: RssArticle[] } {
  const feeds: RssFeed[] = [];
  const articles: RssArticle[] = [];

  const walk = (level: QbRssItems, parents: string[]): void => {
    for (const [name, node] of Object.entries(level)) {
      if (typeof node !== 'object' || node === null) continue;
      if (!isFeed(node)) {
        walk(node, [...parents, name]);
        continue;
      }
      const feed: RssFeed = {
        path: [...parents, name].join(PATH_SEPARATOR),
        // Without a name of its own a feed is called by its address.
        name: (name === node.url && text(node.title)) || name,
        url: node.url,
        isLoading: node.isLoading === true,
        hasError: node.hasError === true,
      };
      feeds.push(feed);
      for (const raw of node.articles ?? []) {
        const article = toArticle(raw, feed);
        if (article) articles.push(article);
      }
    }
  };
  walk(items ?? {}, []);

  feeds.sort((a, b) => a.name.localeCompare(b.name));
  articles.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  return { feeds, articles };
}

/** The path of a feed with another name, in the folder where it is. */
export function renamedPath(path: string, name: string): string {
  return [...path.split(PATH_SEPARATOR).slice(0, -1), feedName(name)].join(PATH_SEPARATOR);
}

/** A backslash would put the feed into a folder. */
export const feedName = (name: string): string => name.trim().replaceAll(PATH_SEPARATOR, '/');

export function toWatch(name: string, rule: QbRssRule): RssWatch {
  const params = rule.torrentParams;
  const lastMatch = new Date(text(rule.lastMatch));
  return {
    name,
    enabled: rule.enabled !== false,
    mustContain: rule.mustContain ?? '',
    mustNotContain: rule.mustNotContain ?? '',
    useRegex: rule.useRegex === true,
    episodeFilter: rule.episodeFilter ?? '',
    onceOnly: rule.smartFilter === true,
    episodes: rule.previouslyMatchedEpisodes ?? [],
    pauseDays: rule.ignoreDays ?? 0,
    lastMatch: Number.isNaN(lastMatch.getTime()) ? null : lastMatch,
    feeds: rule.affectedFeeds ?? [],
    category: (params ? params.category : rule.assignedCategory) ?? '',
    stopped: (params ? params.stopped : rule.addPaused) === true,
  };
}

/** An empty alternative fits every title: `x265 |` would download everything. */
export const cleanWords = (words: string): string =>
  words
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' | ');

/** The rule with the edited fields; whatever else it has stays as it is. */
export function applyWatch(rule: QbRssRule | null, fields: RssWatchFields): QbRssRule {
  const before = rule && toWatch('', rule);
  const clean = fields.useRegex ? (words: string) => words : cleanWords;
  const stoppedChanged = before?.stopped !== fields.stopped;
  // qBittorrent reads the older fields only without `torrentParams`, and old versions know only
  // those. A rule that has none is not given any: its other older fields would be ignored.
  const params =
    !rule || rule.torrentParams
      ? {
          torrentParams: {
            ...rule?.torrentParams,
            category: fields.category,
            ...(stoppedChanged ? { stopped: fields.stopped } : {}),
          },
        }
      : {};
  return {
    ...(rule ?? { enabled: true }),
    mustContain: clean(fields.mustContain),
    mustNotContain: clean(fields.mustNotContain),
    useRegex: fields.useRegex,
    episodeFilter: fields.episodeFilter,
    smartFilter: fields.onceOnly,
    ignoreDays: fields.pauseDays,
    affectedFeeds: fields.feeds,
    assignedCategory: fields.category,
    ...(stoppedChanged ? { addPaused: fields.stopped } : {}),
    ...params,
  };
}

/** One word as qBittorrent reads it: anywhere in the title, with `*`, `?` and `[abc]`. */
function wildcard(word: string): RegExp {
  const pattern = word.replace(
    /\[(!?)(\]?)([^\]]*)(\]?)|[\\^$.*+?()\]{}|]/g,
    (match, not, bracket, set, end) => {
      // Without its end a set is a wrong pattern for the server too, which then fits nothing.
      if (set !== undefined) {
        return `[${not && '^'}${bracket && '\\]'}${set.replace(/[\\[]/g, '\\$&')}${end}`;
      }
      if (match === '*') return '.*';
      if (match === '?') return '.';
      return `\\${match}`;
    },
  );
  return toRegExp(pattern);
}

// JavaScript takes these for plain letters instead of refusing them.
const SERVER_ONLY = /\\[pPQAzZhHRXKG]|\[\[:/;

/** Null for a pattern that is wrong, or that only the server understands. */
export function parseRegex(pattern: string): RegExp | null {
  if (SERVER_ONLY.test(pattern.replaceAll('\\\\', ''))) return null;
  try {
    // The server ignores the case anyway, and JavaScript does not know this way to say it.
    return new RegExp(pattern.replace(/^\(\?i\)/, ''), 'i');
  } catch {
    return null;
  }
}

const toRegExp = (pattern: string): RegExp => parseRegex(pattern) ?? /(?!)/;

/** Whether a title has all words of any of the alternatives. */
export function wordMatcher(expression: string, useRegex = false): (title: string) => boolean {
  if (useRegex) {
    const pattern = toRegExp(expression);
    return (title) => pattern.test(title);
  }
  const alternatives = expression
    .split('|')
    .map((part) => part.split(/\s+/).filter(Boolean).map(wildcard));
  return (title) => alternatives.some((words) => words.every((word) => word.test(title)));
}

// The highest number that qBittorrent reads.
const LAST_EPISODE = 9999;
const WHOLE_SEASON = `0-${LAST_EPISODE}`;

export interface EpisodeFields {
  season: string;
  /** `5`, `1-8`, `5-` for all from there on, or several with commas. Empty is the whole season. */
  episodes: string;
}

/** Null for a filter that is not written as qBittorrent wants it; such a one fits nothing. */
export function parseEpisodeFilter(filter: string): EpisodeFields | null {
  const [, season, rest] = /^(\d{1,4})x(.*);$/.exec(filter) ?? [];
  if (season === undefined) return null;
  const episodes = rest.split(';').filter(Boolean);
  return {
    season,
    episodes: episodes.join() === WHOLE_SEASON ? '' : episodes.join(', '),
  };
}

/** Empty without any condition, null when the fields make no sense. */
export function toEpisodeFilter({ season, episodes }: EpisodeFields): string | null {
  const number = season.trim();
  const parts = episodes
    .split(/[,;]/)
    .map((part) => part.replace(/\s/g, ''))
    .filter(Boolean);
  if (!number) return parts.length ? null : '';
  if (!/^\d{1,4}$/.test(number)) return null;
  const valid = parts.every((part) => {
    const [, first, dash, last] = /^(\d{1,4})(-?)(\d{0,4})$/.exec(part) ?? [];
    return first !== undefined && (!dash || !last || Number(first) <= Number(last));
  });
  return valid ? `${Number(number)}x${parts.join(';') || WHOLE_SEASON};` : null;
}

/**
 * Whether a title is one of the episodes, as qBittorrent decides it. Its ` -_` is a range that has
 * the digits in it, so the second season fits S22 too.
 */
function episodeMatcher(filter: string): (title: string) => boolean {
  if (!filter) return () => true;
  const fields = /^(\d{1,4})x(.*;)$/.exec(filter);
  if (!fields) return () => false;
  const season = Number(fields[1]);
  const parts = fields[2]
    .split(';')
    .filter(Boolean)
    .map((part) => part.replace(/^0+(?=.)/, ''));

  const single = parts
    .filter((part) => !part.includes('-'))
    .map((part) =>
      toRegExp(`\\b(?:s0?${fields[1]}[ -_.]?e0?${part}|${fields[1]}x0?${part})(?:\\D|\\b)`),
    );
  const ranges = parts
    .filter((part) => part.includes('-'))
    .map((part) => part.split('-'))
    .map(([first, last]) => ({ first: Number(first), last: last ? Number(last) : null }));

  return (title) => {
    if (single.some((pattern) => pattern.test(title))) return true;
    const found =
      /\bs0?(\d{1,4})[ -_.]?e(0?\d{1,4})(?:\D|\b)/i.exec(title) ??
      /\b(\d{1,4})x(0?\d{1,4})(?:\D|\b)/i.exec(title);
    if (!found) return false;
    const [theirs, episode] = [Number(found[1]), Number(found[2])];
    return ranges.some(({ first, last }) =>
      last === null
        ? theirs > season || (theirs === season && episode >= first)
        : theirs === season && episode >= first && episode <= last,
    );
  };
}

// The four patterns that qBittorrent starts with.
const EPISODE_NAME =
  /(?:_|\b)(?:s(\d+)e(\d+)|(\d+)x(\d+)|(\d{4}[.-]\d{1,2}[.-]\d{1,2})|(\d{1,2}[.-]\d{1,2}[.-]\d{4}))(?:_|\b)/i;

/** The episode in a title as qBittorrent remembers it, `2x5` or a date. */
export function episodeOf(title: string): string | null {
  const parts = EPISODE_NAME.exec(title)?.slice(1).filter(Boolean);
  return parts?.map((part) => (/^\d+$/.test(part) ? String(Number(part)) : part)).join('x') ?? null;
}

const DAY_MS = 86_400_000;

type WatchHistory = Pick<RssWatch, 'onceOnly' | 'episodes' | 'pauseDays' | 'lastMatch'>;

/** Why the server leaves out an article although the conditions of the watch fit it. */
export function skipReason(
  article: RssArticle,
  { onceOnly, episodes, pauseDays, lastMatch }: WatchHistory,
): 'read' | 'episode' | 'pause' | null {
  if (article.isRead) return 'read';
  if (
    pauseDays > 0 &&
    lastMatch &&
    article.date &&
    article.date.getTime() < lastMatch.getTime() + pauseDays * DAY_MS
  ) {
    return 'pause';
  }
  if (!onceOnly) return null;
  const episode = episodeOf(article.title);
  if (!episode || !episodes.includes(episode)) return null;
  // Whether a repack of the same episode is wanted is a setting of the server. It takes one.
  const again = ['REPACK', 'PROPER']
    .filter((kind) => article.title.toUpperCase().includes(kind))
    .map((kind) => `-${kind}`)
    .join('');
  return again && !episodes.includes(episode + again) ? null : 'episode';
}

type WatchConditions = Pick<
  RssWatch,
  'mustContain' | 'mustNotContain' | 'useRegex' | 'episodeFilter' | 'feeds'
>;

/** Which articles a watch is about, whether or not it has downloaded them already. */
export function watchMatcher(watch: WatchConditions): (article: RssArticle) => boolean {
  const feeds = new Set(watch.feeds);
  const must = wordMatcher(watch.mustContain, watch.useRegex);
  const episode = episodeMatcher(watch.episodeFilter);
  const not = watch.mustNotContain ? wordMatcher(watch.mustNotContain, watch.useRegex) : null;
  return (article) =>
    article.torrentUrl !== null &&
    feeds.has(article.feed.url) &&
    must(article.title) &&
    episode(article.title) &&
    !not?.(article.title);
}

/** Up to two letters that stand for a name where there is no room for it. */
export function initials(name: string): string {
  const words = name.replace(/^https?:\/\/(www\.)?/i, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const telling = words.filter((word) => !/^(rss|feeds?)$/i.test(word));
  const [first = '?', second] = telling.length ? telling : words;
  const letters = second ? [[...first][0], [...second][0]] : [...first].slice(0, 2);
  return letters.join('').toUpperCase();
}

const EPISODE = /^(s\d+(e\d+)*|e\d+|\d+x\d+)$/i;
const RESOLUTION = /^\d{3,4}[pi]$/i;

/** The words of a title that later releases of the same thing will have too. */
export function suggestWords(title: string): string {
  const tokens = title
    .replace(/^\s*\[[^\]]*\]/, '')
    .replace(/\.(iso|img|mkv|mp4|avi|zip|rar|torrent)$/i, '')
    .split(/[\s._\-[\](){}+|,]+/)
    .filter(Boolean);
  const episode = tokens.findIndex((token) => EPISODE.test(token));
  // After the number of the episode comes its own title and the source, which change.
  const lasting =
    episode > 0
      ? [
          ...tokens.slice(0, episode),
          ...tokens.slice(episode).filter((token) => RESOLUTION.test(token)),
        ]
      : tokens.filter((token) => RESOLUTION.test(token) || !/^v?\d+[a-z]?\d*$/i.test(token));
  return [...new Set(lasting.length ? lasting : tokens)].join(' ');
}
