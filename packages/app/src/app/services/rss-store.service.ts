import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { QbRssRule } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import type { QbSetAppPreferences } from '../models/qbittorrent.model';
import type { RssArticle, RssFeed, RssScope, RssWatch, RssWatchFields } from '../models/rss.model';
import { escapeHtml } from '../utils/escape-html';
import {
  applyWatch,
  cleanWords,
  feedName,
  flattenItems,
  renamedPath,
  toWatch,
  watchMatcher,
  wordMatcher,
} from '../utils/rss';
import { MinuteClockService } from './minute-clock.service';
import { QbService } from './qb.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

const MINUTE_MS = 60_000;
/** How often the number of unread articles is asked for while another view is open. */
const BACKGROUND_MINUTES = 5;
const LOOK_AGAIN_MS = 2000;
const MAX_LOOKS = 15;
/** The server needs a few seconds to add what a watch has found; what it cannot add stays unread. */
const MAX_LOOKS_FOR_DOWNLOADS = 5;

const ALL: RssScope = { kind: 'all' };

export interface RssOptions {
  /** The server downloads the feeds at all. */
  processing: boolean;
  /** The server downloads what the watches find. */
  autoDownload: boolean;
  /** Minutes. */
  interval: number;
}

/** The feeds, articles and watches of the current server, and what the RSS view shows of them. */
@Injectable({ providedIn: 'root' })
export class RssStoreService {
  private readonly qbService = inject(QbService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly clock = inject(MinuteClockService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  private readonly _feeds = signal<RssFeed[]>([]);
  private readonly _articles = signal<RssArticle[]>([]);
  private readonly _watches = signal<RssWatch[]>([]);
  private readonly _options = signal<RssOptions | null>(null);
  private readonly _status = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly _scope = signal<RssScope>(ALL);
  private readonly _openKey = signal<string | null>(null);

  public readonly feeds = this._feeds.asReadonly();
  public readonly articles = this._articles.asReadonly();
  public readonly watches = this._watches.asReadonly();
  /** Null until they are known. */
  public readonly options = this._options.asReadonly();
  public readonly status = this._status.asReadonly();
  public readonly scope = this._scope.asReadonly();
  public readonly openKey = this._openKey.asReadonly();
  public readonly query = signal('');
  public readonly unreadOnly = signal(false);
  public readonly refreshing = computed(() => this._feeds().some((feed) => feed.isLoading));

  /** Counts what was changed here, so that an answer from before a change is not shown. */
  private changes = 0;
  private looks = 0;
  private awaited = '';
  private looksForDownloads = 0;
  private lookTimer: ReturnType<typeof setTimeout> | null = null;

  public readonly unreadByFeed = computed(() => {
    const counts = new Map<string, number>();
    for (const { isRead, feed } of this._articles()) {
      if (!isRead) counts.set(feed.path, (counts.get(feed.path) ?? 0) + 1);
    }
    return counts;
  });
  public readonly unreadCount = computed(() =>
    [...this.unreadByFeed().values()].reduce((sum, count) => sum + count, 0),
  );

  private readonly matchers = computed(
    () => new Map(this._watches().map((watch) => [watch.name, watchMatcher(watch)])),
  );

  /** The name of the first running watch that fits an article, by the key of the article. */
  public readonly watchOf = computed(() => {
    const running = this._watches().filter((watch) => watch.enabled);
    const names = new Map<string, string>();
    if (running.length === 0) return names;
    for (const article of this._articles()) {
      const watch = running.find(({ name }) => this.matchers().get(name)?.(article));
      if (watch) names.set(article.key, watch.name);
    }
    return names;
  });

  public readonly unreadByWatch = computed(
    () =>
      new Map(
        [...this.matchers()].map(([name, fits]) => [
          name,
          this._articles().filter((article) => !article.isRead && fits(article)).length,
        ]),
      ),
  );

  public readonly currentWatch = computed(() => {
    const scope = this._scope();
    return scope.kind === 'watch'
      ? (this._watches().find((watch) => watch.name === scope.name) ?? null)
      : null;
  });
  public readonly currentFeed = computed(() => {
    const scope = this._scope();
    return scope.kind === 'feed'
      ? (this._feeds().find((feed) => feed.path === scope.path) ?? null)
      : null;
  });

  private readonly scoped = computed(() => {
    const scope = this._scope();
    if (scope.kind === 'all') return this._articles();
    const fits =
      scope.kind === 'feed'
        ? (article: RssArticle) => article.feed.path === scope.path
        : (this.matchers().get(scope.name) ?? (() => false));
    return this._articles().filter(fits);
  });

  /** What the list shows. An open article stays although opening it has made it read. */
  public readonly visible = computed(() => {
    const query = cleanWords(this.query());
    const unreadOnly = this.unreadOnly();
    const open = this._openKey();
    const fits = query ? wordMatcher(query) : () => true;
    return this.scoped().filter(
      (article) => (!unreadOnly || !article.isRead || article.key === open) && fits(article.title),
    );
  });

  public readonly hasUnreadShown = computed(() =>
    this.visible().some((article) => !article.isRead),
  );

  /**
   * Keeps the data up to date while the calling component lives: every minute while the view is
   * open, and rarely otherwise, for the number in the sidebar.
   */
  public connect(viewOpen: () => boolean): void {
    effect((onCleanup) => {
      const serverId = this.serverStore.currentServerId();
      untracked(() => this.reset());
      if (serverId) untracked(() => void this.load());
      onCleanup(() => this.stopLooking());
    });

    effect(() => {
      const open = viewOpen();
      const now = this.clock.now();
      untracked(() => {
        if (document.hidden || this._status() === 'loading') return;
        const due = this._feeds().length > 0 && (now / MINUTE_MS) % BACKGROUND_MINUTES === 0;
        if (open || due) void this.load();
      });
    });

    effect(() => {
      if (viewOpen() && this.serverStore.currentServerId())
        untracked(() => void this.loadOptions());
    });
  }

  public async load(): Promise<void> {
    const serverId = this.serverStore.currentServerId();
    if (!serverId) return;
    const changes = this.changes;
    try {
      const [items, rules] = await Promise.all([
        this.qbService.rss.items(serverId),
        this.qbService.rss.rules(serverId),
      ]);
      if (serverId !== this.serverStore.currentServerId()) return;
      if (changes !== this.changes) return await this.load();

      const { feeds, articles } = flattenItems(items);
      this._feeds.set(feeds);
      this._articles.set(articles);
      this._watches.set(sortedWatches(rules));
      this._status.set('ready');
      this.keepScope();
      this.lookAgainWhileLoading();
    } catch (error) {
      if (serverId !== this.serverStore.currentServerId()) return;
      console.error(RssStoreService.name, 'load', error);
      // What was loaded before is still worth showing.
      if (this._status() !== 'ready') this._status.set('error');
    }
  }

  public async retry(): Promise<void> {
    this._status.set('loading');
    await Promise.all([this.load(), this.loadOptions()]);
  }

  public select(scope: RssScope): void {
    this._scope.set(scope);
    this._openKey.set(null);
    this.query.set('');
    this.keepScope();
  }

  public async toggleOpen(article: RssArticle): Promise<void> {
    const open = this._openKey() !== article.key;
    this._openKey.set(open ? article.key : null);
    if (open) await this.markRead([article]);
  }

  public async markRead(articles: RssArticle[]): Promise<void> {
    const serverId = this.serverStore.currentServerId();
    const unread = articles.filter((article) => !article.isRead);
    if (!serverId || unread.length === 0) return;

    this.setRead(new Set(unread.map((article) => article.key)));
    const paths = this.wholeFeeds(unread);
    const done = await this.run('read-failed', async () => {
      for (const path of paths) await this.qbService.rss.markAsRead(serverId, path);
      for (const article of unread) {
        if (!paths.has(article.feed.path)) {
          await this.qbService.rss.markAsRead(serverId, article.feed.path, article.id);
        }
      }
    });
    if (!done) await this.load();
  }

  public async refresh(feeds: RssFeed[] = this._feeds()): Promise<void> {
    const serverId = this.serverStore.currentServerId();
    if (!serverId || feeds.length === 0) return;
    await this.run('refresh-failed', async () => {
      // One feed that fails must not keep the others from refreshing.
      const results = await Promise.allSettled(
        feeds.map((feed) => this.qbService.rss.refreshItem(serverId, feed.path)),
      );
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
    });
    this.looks = 0;
    await this.load();
  }

  public addFeed(url: string, name: string): Promise<boolean> {
    return this.change('add-feed-failed', (serverId) =>
      this.qbService.rss.addFeed(serverId, url.trim(), feedName(name)),
    );
  }

  public async renameFeed(feed: RssFeed, name: string): Promise<boolean> {
    const path = renamedPath(feed.path, name);
    if (path === feed.path) return true;
    const shown = this.currentFeed()?.path === feed.path;
    const renamed = await this.change('rename-feed-failed', (serverId) =>
      this.qbService.rss.moveItem(serverId, feed.path, path),
    );
    if (renamed && shown) this.select({ kind: 'feed', path });
    return renamed;
  }

  public removeFeed(feed: RssFeed): Promise<boolean> {
    return this.change('remove-feed-failed', (serverId) =>
      this.qbService.rss.removeItem(serverId, feed.path),
    );
  }

  public watchNameTaken(name: string, except?: string): boolean {
    const wanted = name.trim();
    return wanted !== except && this._watches().some((watch) => watch.name === wanted);
  }

  /** Adds a watch, or changes the one that is called `original`, and shows it. */
  public async saveWatch(original: string | null, fields: RssWatchFields): Promise<boolean> {
    const name = fields.name.trim();
    const saved = await this.change('save-watch-failed', async (serverId) => {
      const rule = original === null ? null : await this.currentRule(serverId, original);
      if (rule && original !== null && original !== name) {
        await this.qbService.rss.renameRule(serverId, original, name);
      }
      await this.qbService.rss.setRule(serverId, name, applyWatch(rule, fields));
    });
    if (saved) {
      this.select({ kind: 'watch', name });
      // By then the server has added what it found, and marked it read.
      this.lookAgain();
    }
    return saved;
  }

  public async setWatchEnabled(watch: RssWatch, enabled: boolean): Promise<boolean> {
    const set = await this.change('save-watch-failed', async (serverId) => {
      const rule = await this.currentRule(serverId, watch.name);
      if (rule) await this.qbService.rss.setRule(serverId, watch.name, { ...rule, enabled });
    });
    if (set && enabled) this.lookAgain();
    return set;
  }

  public removeWatch(watch: RssWatch): Promise<boolean> {
    return this.change('remove-watch-failed', (serverId) =>
      this.qbService.rss.removeRule(serverId, watch.name),
    );
  }

  public async setOption(option: 'processing' | 'autoDownload', on: boolean): Promise<void> {
    const prefs: QbSetAppPreferences =
      option === 'processing'
        ? { rss_processing_enabled: on }
        : { rss_auto_downloading_enabled: on };
    const set = await this.change('option-failed', (serverId) =>
      this.qbService.app.setPreferences(serverId, prefs),
    );
    if (!set) return;
    this._options.update((options) => options && { ...options, [option]: on });
    this.lookAgain();
  }

  /** The rule as it is now: the server keeps in it which episodes it has downloaded. */
  private async currentRule(serverId: string, name: string): Promise<QbRssRule | null> {
    return (await this.qbService.rss.rules(serverId))[name] ?? null;
  }

  private async loadOptions(): Promise<void> {
    const serverId = this.serverStore.currentServerId();
    if (!serverId) return;
    try {
      const prefs = await this.qbService.app.preferences(serverId);
      if (serverId !== this.serverStore.currentServerId()) return;
      this._options.set({
        processing: prefs.rss_processing_enabled,
        autoDownload: prefs.rss_auto_downloading_enabled,
        interval: prefs.rss_refresh_interval,
      });
    } catch (error) {
      // Only the note about switched off RSS is missing; `call()` has reported the problem.
      console.error(RssStoreService.name, 'loadOptions', error);
    }
  }

  /** The feeds in which nothing would stay unread, so that one request does for all. */
  private wholeFeeds(articles: RssArticle[]): Set<string> {
    if (articles.length < 2) return new Set();
    const counts = new Map<string, number>();
    for (const { feed } of articles) counts.set(feed.path, (counts.get(feed.path) ?? 0) + 1);
    const left = this.unreadByFeed();
    return new Set([...counts.keys()].filter((path) => !left.get(path)));
  }

  private setRead(keys: ReadonlySet<string>): void {
    this.changes++;
    this._articles.update((articles) =>
      articles.map((article) => (keys.has(article.key) ? { ...article, isRead: true } : article)),
    );
  }

  /** Runs a change and loads what it has led to. */
  private async change(
    failedKey: string,
    action: (serverId: string) => Promise<void>,
  ): Promise<boolean> {
    const serverId = this.serverStore.currentServerId();
    if (!serverId) return false;
    const done = await this.run(failedKey, () => action(serverId));
    this.changes++;
    this.looks = 0;
    await this.load();
    return done;
  }

  private async run(failedKey: string, action: () => Promise<void>): Promise<boolean> {
    try {
      await action();
      return true;
    } catch (error) {
      console.error(RssStoreService.name, failedKey, error);
      this.toastService.danger(
        // The toast shows HTML, and the server may repeat a name or an address.
        escapeHtml(error instanceof Error ? error.message : String(error)),
        this.translateService.instant(`pages.main.rss.toast.${failedKey}`),
      );
      return false;
    }
  }

  // Whatever was selected may be gone.
  private keepScope(): void {
    const scope = this._scope();
    if (
      (scope.kind === 'feed' && !this.currentFeed()) ||
      (scope.kind === 'watch' && !this.currentWatch())
    ) {
      this._scope.set(ALL);
    }
  }

  // The server downloads the feeds after it has answered.
  private lookAgainWhileLoading(): void {
    if (!this.refreshing()) this.looks = 0;
    else if (this.looks++ < MAX_LOOKS) return this.lookAgain();
    this.lookAgainForDownloads();
  }

  // Whatever the server downloads by itself becomes read. Until then the watch may already know its
  // episode, so it does not tell which of the unread ones are still to come.
  private lookAgainForDownloads(): void {
    const options = this._options();
    if (!options?.processing || !options.autoDownload) return;
    const watchOf = this.watchOf();
    const awaited = this._articles()
      .filter((article) => !article.isRead && watchOf.has(article.key))
      .map((article) => article.key)
      .join();
    if (awaited !== this.awaited) this.looksForDownloads = 0;
    this.awaited = awaited;
    if (awaited && this.looksForDownloads++ < MAX_LOOKS_FOR_DOWNLOADS) this.lookAgain();
  }

  private lookAgain(): void {
    this.stopLooking();
    this.lookTimer = setTimeout(() => void this.load(), LOOK_AGAIN_MS);
  }

  private stopLooking(): void {
    if (this.lookTimer !== null) clearTimeout(this.lookTimer);
    this.lookTimer = null;
  }

  private reset(): void {
    this.stopLooking();
    this.looks = 0;
    this.awaited = '';
    this.looksForDownloads = 0;
    this._feeds.set([]);
    this._articles.set([]);
    this._watches.set([]);
    this._options.set(null);
    this._status.set('loading');
    this._scope.set(ALL);
    this._openKey.set(null);
    this.query.set('');
    this.unreadOnly.set(false);
  }
}

const sortedWatches = (rules: Record<string, QbRssRule>): RssWatch[] =>
  Object.entries(rules ?? {})
    .map(([name, rule]) => toWatch(name, rule))
    .sort((a, b) => a.name.localeCompare(b.name));
