import type { QbRssArticle, QbRssFeed, QbRssItems, QbRssRule } from '@bitbutler/shared';

export type { QbRssArticle, QbRssFeed, QbRssItems, QbRssRule };

export interface RssFeed {
  /** Its place on the server, which every call names it by: the folders and the name. */
  path: string;
  name: string;
  url: string;
  isLoading: boolean;
  hasError: boolean;
}

export interface RssArticle {
  /** Unique across the feeds. */
  key: string;
  id: string;
  feed: RssFeed;
  title: string;
  date: Date | null;
  /** The page of the article, only if it is one that a browser can open. */
  link: string | null;
  /** As the feed gives it, which is mostly HTML; show it only through `htmlToText()`. */
  description: string;
  isRead: boolean;
  /** Null when there is nothing to download. */
  torrentUrl: string | null;
}

/** An auto-download rule of qBittorrent. */
export interface RssWatch {
  name: string;
  enabled: boolean;
  mustContain: string;
  mustNotContain: string;
  /** The two above are regular expressions. */
  useRegex: boolean;
  /** As qBittorrent writes it: `2x5;8-;`. Empty without one. */
  episodeFilter: string;
  /** Every episode is downloaded only once. */
  onceOnly: boolean;
  /** The episodes that it has downloaded, as `episodeOf()` names them. */
  episodes: string[];
  /** Days without a download after a match; 0 is no pause. */
  pauseDays: number;
  /** The date of the article that it downloaded last. */
  lastMatch: Date | null;
  /** The addresses of the feeds it looks at. */
  feeds: string[];
  category: string;
  stopped: boolean;
}

/** What the editor of a watch changes. */
export type RssWatchFields = Pick<
  RssWatch,
  | 'name'
  | 'mustContain'
  | 'mustNotContain'
  | 'useRegex'
  | 'episodeFilter'
  | 'onceOnly'
  | 'pauseDays'
  | 'feeds'
  | 'category'
  | 'stopped'
>;

export type RssScope =
  { kind: 'all' } | { kind: 'feed'; path: string } | { kind: 'watch'; name: string };
