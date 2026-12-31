/**
 * An article as qBittorrent gives it. It passes on elements of the feed that it does not know under
 * their own names. `isRead` is missing until the article is read.
 */
export interface QbRssArticle {
  id?: string;
  title?: string;
  description?: string;
  date?: string;
  link?: string;
  /** The link again when the feed names no torrent. */
  torrentURL?: string;
  isRead?: boolean;
  [element: string]: unknown;
}

export interface QbRssFeed {
  uid: string;
  url: string;
  title?: string;
  isLoading?: boolean;
  hasError?: boolean;
  articles?: QbRssArticle[];
}

/** Feeds and folders by name. A folder has no `uid`. */
export interface QbRssItems {
  [name: string]: QbRssFeed | QbRssItems;
}

/** An auto-download rule. What is not listed here is kept as it came. */
export interface QbRssRule {
  enabled?: boolean;
  /** Words that all have to be in the title; `|` separates alternatives. */
  mustContain?: string;
  mustNotContain?: string;
  useRegex?: boolean;
  /** The season and its episodes: `2x5;8-10;12-;`. */
  episodeFilter?: string;
  /** Downloads each episode once; `previouslyMatchedEpisodes` has those it knows. */
  smartFilter?: boolean;
  previouslyMatchedEpisodes?: string[];
  /** For how long nothing is downloaded after a match, counted from the date of that article. */
  ignoreDays?: number;
  lastMatch?: string;
  /** The addresses of the feeds. */
  affectedFeeds?: string[];
  /** Read only when there are no `torrentParams`. */
  assignedCategory?: string;
  addPaused?: boolean | null;
  savePath?: string;
  torrentParams?: { category?: string; stopped?: boolean; [param: string]: unknown };
  [field: string]: unknown;
}
