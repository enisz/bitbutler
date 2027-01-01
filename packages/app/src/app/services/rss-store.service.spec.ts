import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { QbRssItems, QbRssRule } from '../models/rss.model';
import { MinuteClockService } from './minute-clock.service';
import { QbService } from './qb.service';
import { RssStoreService } from './rss-store.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

const MINUTE = 60_000;

const article = (id: string, title: string, isRead = false) => ({
  id,
  title,
  isRead,
  torrentURL: `https://a.example/${id}.torrent`,
});

describe('RssStoreService', () => {
  let store: RssStoreService;
  let items: QbRssItems;
  let rules: Record<string, QbRssRule>;
  const currentServerId = signal<string | null>('s1');
  const now = signal(MINUTE);
  const viewOpen = signal(false);
  const toast = { danger: vi.fn() };
  const app = { preferences: vi.fn(), setPreferences: vi.fn() };
  const rss = {
    items: vi.fn(),
    rules: vi.fn(),
    addFeed: vi.fn(),
    removeItem: vi.fn(),
    moveItem: vi.fn(),
    refreshItem: vi.fn(),
    markAsRead: vi.fn(),
    setRule: vi.fn(),
    renameRule: vi.fn(),
    removeRule: vi.fn(),
  };
  const titles = () => store.visible().map((a) => a.title);
  const flush = async () => {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    currentServerId.set('s1');
    now.set(MINUTE);
    viewOpen.set(true);
    items = {
      A: {
        uid: '1',
        url: 'u1',
        articles: [article('1', 'debian amd64'), article('2', 'debian arm64')],
      },
      B: { uid: '2', url: 'u2', articles: [article('3', 'ubuntu', true)] },
    };
    rules = {
      Debian: { mustContain: 'debian', mustNotContain: 'arm64', affectedFeeds: ['u1'] },
      Paused: { enabled: false, mustContain: 'ubuntu', affectedFeeds: ['u2'] },
    };
    rss.items.mockImplementation(async () => structuredClone(items));
    rss.rules.mockImplementation(async () => structuredClone(rules));
    app.preferences.mockResolvedValue({
      rss_processing_enabled: true,
      rss_auto_downloading_enabled: false,
      rss_refresh_interval: 30,
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: QbService, useValue: { app, rss } },
        { provide: ServerStoreService, useValue: { currentServerId } },
        { provide: MinuteClockService, useValue: { now } },
        { provide: ToastService, useValue: toast },
      ],
    });
    store = TestBed.inject(RssStoreService);
    TestBed.runInInjectionContext(() => store.connect(viewOpen));
    await flush();
  });

  afterEach(() => vi.useRealTimers());

  it('counts what is unread and names the running watch of an article', () => {
    expect(store.status()).toBe('ready');
    expect(store.unreadCount()).toBe(2);
    expect([...store.watchOf().values()]).toEqual(['Debian']);
    expect(store.unreadByWatch().get('Debian')).toBe(1);
    expect(store.options()).toEqual({ processing: true, autoDownload: false, interval: 30 });
  });

  it('narrows the list to a feed, a watch, a search and what is unread', () => {
    store.select({ kind: 'feed', path: 'B' });
    expect(titles()).toEqual(['ubuntu']);
    store.select({ kind: 'watch', name: 'Debian' });
    expect(titles()).toEqual(['debian amd64']);
    store.select({ kind: 'all' });
    store.query.set('ARM64 |');
    expect(titles()).toEqual(['debian arm64']);
    store.query.set('');
    store.unreadOnly.set(true);
    expect(titles()).toEqual(['debian amd64', 'debian arm64']);
  });

  it('marks an article read when it opens, and keeps it in the list of unread ones', async () => {
    store.unreadOnly.set(true);
    await store.toggleOpen(store.visible()[0]);
    expect(rss.markAsRead.mock.calls).toEqual([['s1', 'A', '1']]);
    expect(titles()).toHaveLength(2);
    expect(store.unreadCount()).toBe(1);
    await store.toggleOpen(store.visible()[0]);
    expect(titles()).toEqual(['debian arm64']);
  });

  it('marks a feed with one request, but only the shown articles of a part of it', async () => {
    await store.markRead(store.articles());
    expect(rss.markAsRead.mock.calls).toEqual([['s1', 'A']]);

    items['A'] = {
      uid: '1',
      url: 'u1',
      articles: [article('1', 'x 1'), article('2', 'x 2'), article('3', 'y')],
    };
    await store.load();
    rss.markAsRead.mockClear();
    store.query.set('x');
    await store.markRead(store.visible());
    expect(rss.markAsRead.mock.calls).toEqual([
      ['s1', 'A', '1'],
      ['s1', 'A', '2'],
    ]);
  });

  it('shows what the server has again when marking fails', async () => {
    rss.markAsRead.mockRejectedValue(new Error('<b>no</b>'));
    await store.markRead([store.articles()[0]]);
    expect(toast.danger).toHaveBeenCalledWith(
      '&lt;b&gt;no&lt;/b&gt;',
      'pages.main.rss.toast.read-failed',
    );
    expect(store.unreadCount()).toBe(2);
  });

  it('does not let an answer from before a change bring back the old state', async () => {
    let answer!: (value: QbRssItems) => void;
    const old = structuredClone(items);
    rss.items.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const loading = store.load();
    items['A'] = { uid: '1', url: 'u1', articles: [article('1', 'debian amd64', true)] };
    await store.markRead([store.articles()[0]]);
    answer(old);
    await loading;
    expect(store.unreadCount()).toBe(0);
  });

  it('looks again until the server has added what the watches have found', async () => {
    await store.setOption('autoDownload', true);
    rss.items.mockClear();
    await vi.advanceTimersByTimeAsync(4000);
    expect(store.unreadByWatch().get('Debian')).toBe(1);
    items = { A: { uid: '1', url: 'u1', articles: [article('1', 'debian amd64', true)] } };
    await vi.advanceTimersByTimeAsync(2000);
    expect(store.unreadByWatch().get('Debian')).toBe(0);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(rss.items).toHaveBeenCalledTimes(3);
  });

  it('gives up on an article that the server cannot add', async () => {
    await store.setOption('autoDownload', true);
    await vi.advanceTimersByTimeAsync(30_000);
    rss.items.mockClear();
    await store.load();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(rss.items).toHaveBeenCalledOnce();
  });

  it('refreshes every feed even if one fails, and looks again until they are loaded', async () => {
    rss.refreshItem.mockRejectedValueOnce(new Error('x'));
    (items['A'] as { isLoading?: boolean }).isLoading = true;
    await store.refresh();
    expect(rss.refreshItem).toHaveBeenCalledTimes(2);
    expect(toast.danger).toHaveBeenCalledTimes(1);
    expect(store.refreshing()).toBe(true);

    (items['A'] as { isLoading?: boolean }).isLoading = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(store.refreshing()).toBe(false);
    const calls = rss.items.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(rss.items).toHaveBeenCalledTimes(calls);
  });

  it('renames a rule before it saves it, from the state that the server has now', async () => {
    rules['Debian'] = { ...rules['Debian'], previouslyMatchedEpisodes: ['1x1'] };
    rss.renameRule.mockImplementation(async (_: string, from: string, to: string) => {
      rules[to] = rules[from];
      delete rules[from];
    });
    const saved = await store.saveWatch('Debian', {
      name: ' New ',
      mustContain: 'debian',
      mustNotContain: '',
      feeds: ['u1'],
      useRegex: false,
      episodeFilter: '',
      onceOnly: false,
      pauseDays: 0,
      category: '',
      stopped: false,
    });
    expect(saved).toBe(true);
    expect(rss.renameRule).toHaveBeenCalledWith('s1', 'Debian', 'New');
    expect(rss.setRule).toHaveBeenCalledWith(
      's1',
      'New',
      expect.objectContaining({ mustNotContain: '', previouslyMatchedEpisodes: ['1x1'] }),
    );
    expect(store.currentWatch()?.name).toBe('New');
  });

  it('turns a watch on and off without changing the rest of it', async () => {
    await store.setWatchEnabled(store.watches()[0], false);
    expect(rss.setRule).toHaveBeenCalledWith('s1', 'Debian', {
      ...rules['Debian'],
      enabled: false,
    });
  });

  it('shows everything again when the selected feed is gone, and follows a renamed one', async () => {
    store.select({ kind: 'feed', path: 'B' });
    rss.moveItem.mockImplementation(async () => {
      items['C'] = items['B'];
      delete items['B'];
    });
    await store.renameFeed(store.currentFeed()!, 'C');
    expect(store.currentFeed()?.path).toBe('C');
    rss.removeItem.mockImplementation(async () => delete items['C']);
    await store.removeFeed(store.currentFeed()!);
    expect(store.scope()).toEqual({ kind: 'all' });
  });

  it('loads every minute while the view is open, and every fifth one otherwise', async () => {
    const loads = async (minute: number) => {
      const before = rss.items.mock.calls.length;
      now.set(minute * MINUTE);
      await flush();
      return rss.items.mock.calls.length - before;
    };
    expect(await loads(2)).toBe(1);
    viewOpen.set(false);
    await flush();
    expect(await loads(3)).toBe(0);
    expect(await loads(5)).toBe(1);
  });

  it('forgets the data of the server before', async () => {
    let answer!: (value: QbRssItems) => void;
    rss.items.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    currentServerId.set('s2');
    await flush();
    expect(store.feeds()).toEqual([]);
    expect(store.status()).toBe('loading');
    answer({});
    await flush();
    expect(store.status()).toBe('ready');
  });

  it('reports a failed first load only, and can try again', async () => {
    rss.items.mockRejectedValueOnce(new Error('x'));
    await store.load();
    expect(store.status()).toBe('ready');

    rss.items.mockRejectedValueOnce(new Error('x'));
    currentServerId.set('s2');
    await flush();
    expect(store.status()).toBe('error');
    await store.retry();
    expect(store.status()).toBe('ready');
  });

  it('changes a switch of the server', async () => {
    await store.setOption('autoDownload', true);
    expect(app.setPreferences).toHaveBeenCalledWith('s1', { rss_auto_downloading_enabled: true });
    expect(store.options()?.autoDownload).toBe(true);
  });
});
