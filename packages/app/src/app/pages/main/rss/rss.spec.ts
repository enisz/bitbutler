import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { RssArticle, RssFeed, RssScope, RssWatch } from '../../../models/rss.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ElectronService } from '../../../services/electron.service';
import { PlatformService } from '../../../services/platform.service';
import { RssActionsService } from '../../../services/rss-actions.service';
import { type RssOptions, RssStoreService } from '../../../services/rss-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { Rss } from './rss';

const feed: RssFeed = { path: 'A', name: 'A', url: 'u1', isLoading: false, hasError: false };
const HOUR = 3_600_000;

const article = (key: string, rest: Partial<RssArticle> = {}): RssArticle => ({
  key,
  id: key,
  feed,
  title: `title ${key}`,
  date: new Date(),
  link: 'https://a.example/',
  description: '<p>Hello <b>you</b></p><img src="x" onerror="alert(1)">',
  isRead: false,
  torrentUrl: 'https://a.example/x.torrent',
  ...rest,
});

describe('Rss', () => {
  let fixture: ComponentFixture<Rss>;
  const emit = vi.fn();
  const openExternalUrl = vi.fn();
  const actions = { editFeed: vi.fn(), editWatch: vi.fn() };
  const isPhone = signal(false);
  const torrentsMap = signal(new Map<string, { name: string }>());
  const articles = signal<RssArticle[]>([]);
  const store = {
    status: signal<'loading' | 'ready' | 'error'>('ready'),
    feeds: signal<RssFeed[]>([feed]),
    watches: signal<Partial<RssWatch>[]>([]),
    options: signal<RssOptions | null>(null),
    scope: signal<RssScope>({ kind: 'all' }),
    query: signal(''),
    unreadOnly: signal(false),
    openKey: signal<string | null>(null),
    refreshing: signal(false),
    currentWatch: signal<Partial<RssWatch> | null>(null),
    currentFeed: signal<RssFeed | null>(null),
    watchOf: signal(new Map<string, string>()),
    articles,
    visible: computed(() => articles()),
    toggleOpen: vi.fn(),
    markRead: vi.fn(),
    setOption: vi.fn(),
    setWatchEnabled: vi.fn(),
    retry: vi.fn(),
  };
  const all = (id: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`),
  ];
  const q = (id: string) => all(id)[0];

  beforeEach(() => {
    vi.clearAllMocks();
    store.status.set('ready');
    store.feeds.set([feed]);
    store.watches.set([]);
    store.options.set({ processing: true, autoDownload: true, interval: 30 });
    store.query.set('');
    store.openKey.set(null);
    store.currentWatch.set(null);
    store.currentFeed.set(null);
    isPhone.set(false);
    torrentsMap.set(new Map());
    articles.set([article('1')]);
    TestBed.configureTestingModule({
      imports: [Rss],
      providers: [
        { provide: RssStoreService, useValue: store },
        { provide: RssActionsService, useValue: actions },
        { provide: PlatformService, useValue: { isPhone } },
        { provide: TorrentStoreService, useValue: { torrentsMap } },
        { provide: CommandBusService, useValue: { emit } },
        { provide: ElectronService, useValue: { openExternalUrl } },
      ],
    });
    fixture = TestBed.createComponent(Rss);
    fixture.detectChanges();
  });

  it('groups the articles by day', () => {
    articles.set([
      article('1'),
      article('2', { date: new Date(new Date().setHours(0, 0, 0, 0) - HOUR) }),
      article('3', { date: new Date(Date.now() - 100 * HOUR) }),
      article('4', { date: null }),
    ]);
    fixture.detectChanges();
    const days = [...fixture.nativeElement.querySelectorAll('.bb-rss-day')] as HTMLElement[];
    expect(days.map((day) => day.textContent)).toEqual([
      'pages.main.rss.day.today',
      'pages.main.rss.day.yesterday',
      'pages.main.rss.day.earlier',
    ]);
    expect(all('rss-row')).toHaveLength(4);
  });

  it('opens the dialog for adding with the link, and marks the article read', () => {
    q('rss-download').click();
    expect(emit).toHaveBeenCalledWith({
      type: 'UI_ADD_TORRENT',
      mode: 'link',
      links: ['https://a.example/x.torrent'],
    });
    expect(store.markRead).toHaveBeenCalledWith([articles()[0]]);
  });

  it('offers no download for an article without a torrent or one that is there already', () => {
    const hash = 'a'.repeat(40);
    torrentsMap.set(
      new Map([
        [hash, { name: 'other' }],
        ['h2', { name: 'title 3' }],
      ]),
    );
    articles.set([
      article('1', { torrentUrl: null }),
      article('2', { torrentUrl: `magnet:?xt=urn:btih:${hash.toUpperCase()}` }),
      article('3'),
    ]);
    fixture.detectChanges();
    expect(q('rss-download')).toBeUndefined();
    expect(all('rss-added')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('pages.main.rss.no-torrent');
  });

  it('shows the description of the open article as text only', () => {
    store.openKey.set('1');
    fixture.detectChanges();
    expect(q('rss-detail').querySelector('p')?.textContent).toBe('Hello you');
    expect(q('rss-detail').querySelector('img')).toBeNull();
    q('rss-link').click();
    expect(openExternalUrl).toHaveBeenCalledWith('https://a.example/');
    q('rss-watch-like').click();
    expect(actions.editWatch).toHaveBeenCalledWith(null, 'title');
  });

  it('offers to watch for what is searched, in the selected feed', () => {
    expect(q('rss-offer')).toBeUndefined();
    store.query.set(' title ');
    store.currentFeed.set(feed);
    fixture.detectChanges();
    q('rss-offer').querySelector('button')!.click();
    expect(actions.editWatch).toHaveBeenCalledWith(null, 'title', feed);
  });

  it('shows the rule of the selected watch and switches it', () => {
    const watch = { name: 'W', enabled: true, mustContain: 'x', mustNotContain: '' };
    store.currentWatch.set(watch);
    fixture.detectChanges();
    expect(q('rss-watch-bar').textContent).toContain('pages.main.rss.watch.must');
    expect(q('rss-watch-bar').textContent).not.toContain('watch.season');
    store.currentWatch.set({ ...watch, episodeFilter: '2x5-;' });
    fixture.detectChanges();
    expect(q('rss-watch-bar').textContent).toContain('pages.main.rss.watch.episodes');
    store.currentWatch.set(watch);
    fixture.detectChanges();
    q('rss-watch-enabled').click();
    expect(store.setWatchEnabled).toHaveBeenCalledWith(watch, false);
    q('rss-watch-edit').click();
    expect(actions.editWatch).toHaveBeenCalledWith(watch);
  });

  it('tells about the switches of the server only when they are in the way', () => {
    expect(q('rss-off')).toBeUndefined();
    store.options.set({ processing: true, autoDownload: false, interval: 30 });
    fixture.detectChanges();
    expect(q('rss-off')).toBeUndefined();

    store.watches.set([{ enabled: true }]);
    fixture.detectChanges();
    expect(q('rss-processing')).toBeUndefined();
    q('rss-auto-download').querySelector('input')!.click();
    expect(store.setOption).toHaveBeenCalledWith('autoDownload', true);

    store.options.set({ processing: false, autoDownload: false, interval: 30 });
    fixture.detectChanges();
    q('rss-processing').querySelector('input')!.click();
    expect(store.setOption).toHaveBeenCalledWith('processing', true);
  });

  it('shows a hundred articles, and more when asked', () => {
    articles.set(Array.from({ length: 150 }, (_, i) => article(String(i))));
    fixture.detectChanges();
    expect(all('rss-row')).toHaveLength(100);
    q('rss-more').click();
    fixture.detectChanges();
    expect(all('rss-row')).toHaveLength(150);
    expect(q('rss-more')).toBeUndefined();
  });

  it('explains itself without feeds, and offers another try after a failure', () => {
    store.feeds.set([]);
    fixture.detectChanges();
    q('rss-first').querySelector('button')!.click();
    expect(actions.editFeed).toHaveBeenCalled();
    store.status.set('error');
    fixture.detectChanges();
    q('rss-error').querySelector('button')!.click();
    expect(store.retry).toHaveBeenCalled();
  });

  it('has only an icon to download with on a phone', () => {
    isPhone.set(true);
    fixture.detectChanges();
    expect(q('rss-download').textContent?.trim()).toBe('');
    expect(q('rss-download').getAttribute('aria-label')).toBe('pages.main.rss.download-title');
  });
});
