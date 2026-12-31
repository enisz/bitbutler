import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import type { RssArticle, RssFeed, RssWatch } from '../../models/rss.model';
import { QbService } from '../../services/qb.service';
import { type RssOptions, RssStoreService } from '../../services/rss-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { footerOrder } from '../../test-utils/footer-order';
import { RssWatchEditor } from './rss-watch-editor';

const feeds = ['u1', 'u2'].map((url): RssFeed => ({
  path: url,
  name: url,
  url,
  isLoading: false,
  hasError: false,
}));
const article = (title: string, isRead = false) =>
  ({ key: title, title, isRead, torrentUrl: 'magnet:?', feed: feeds[0] }) as RssArticle;
const watch: RssWatch = {
  name: 'W',
  enabled: true,
  mustContain: 'debian',
  mustNotContain: '',
  useRegex: false,
  episodeFilter: '',
  onceOnly: false,
  episodes: [],
  pauseDays: 0,
  lastMatch: null,
  feeds: ['u1', 'gone'],
  category: 'linux',
  stopped: true,
};

const NO_CONDITIONS = { useRegex: false, episodeFilter: '', onceOnly: false, pauseDays: 0 };

describe('RssWatchEditor', () => {
  let fixture: ComponentFixture<RssWatchEditor>;
  const modal = { close: vi.fn(), dismiss: vi.fn() };
  const createCategory = vi.fn();
  const store = {
    feeds: signal(feeds),
    articles: signal([article('debian 13'), article('debian 12', true), article('ubuntu')]),
    options: signal<RssOptions | null>(null),
    watchNameTaken: (name: string, except?: string) => name === 'Taken' && except !== 'Taken',
    saveWatch: vi.fn(),
  };
  const q = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  const text = (id: string) => q(id).textContent?.trim();
  const type = (id: string, value: string) => {
    const field = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const open = (inputs: Record<string, unknown> = {}) => {
    fixture = TestBed.createComponent(RssWatchEditor);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const save = async () => {
    q('rss-watch-save').click();
    await fixture.whenStable();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    store.articles.set([article('debian 13'), article('debian 12', true), article('ubuntu')]);
    store.saveWatch.mockResolvedValue(true);
    store.options.set({ processing: true, autoDownload: true, interval: 30 });
    TestBed.configureTestingModule({
      imports: [RssWatchEditor],
      providers: [
        { provide: NgbActiveModal, useValue: modal },
        { provide: RssStoreService, useValue: store },
        { provide: QbService, useValue: { torrents: { createCategory } } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
        {
          provide: TorrentStoreService,
          useValue: { categoriesMap: signal(new Map([['linux', {}]])) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it('starts a watch for the words in every feed, called by the words', async () => {
    open({ words: 'debian' });
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
    expect(fixture.componentInstance['matches']()).toHaveLength(2);
    expect(text('rss-watch-outcome')).toContain('outcome.now');
    await save();
    expect(store.saveWatch).toHaveBeenCalledWith(null, {
      name: 'debian',
      mustContain: 'debian',
      mustNotContain: '',
      feeds: ['u1', 'u2'],
      category: '',
      stopped: false,
      ...NO_CONDITIONS,
    });
    expect(modal.close).toHaveBeenCalled();
  });

  it('looks only at the feed it was started for', () => {
    open({ words: 'x', feed: feeds[1] });
    expect(fixture.componentInstance.form.value.feeds).toEqual(['u2']);
  });

  it('can be saved after only the words have changed, and keeps a feed that is not there', async () => {
    open({ watch });
    expect(q('rss-watch-save').disabled).toBe(true);
    type('rss-watch-not', '12');
    expect(q('rss-watch-save').disabled).toBe(false);
    await save();
    expect(store.saveWatch).toHaveBeenCalledWith('W', {
      name: 'W',
      mustContain: 'debian',
      mustNotContain: '12',
      feeds: ['u1', 'gone'],
      category: 'linux',
      stopped: true,
      ...NO_CONDITIONS,
    });
  });

  it('does not turn the preview around while an alternative is being typed', () => {
    open({ words: 'debian' });
    type('rss-watch-not', '12 | ');
    expect(fixture.componentInstance['matches']().map((m) => m.article.title)).toEqual([
      'debian 13',
    ]);
  });

  it('warns that a watch without words downloads everything', () => {
    open();
    expect(text('rss-watch-must-hint')).toContain('everything-hint');
    expect(q('rss-watch-save').disabled).toBe(true);
    type('rss-watch-name', 'All');
    expect(q('rss-watch-save').disabled).toBe(false);
  });

  it('needs a free name and a feed', () => {
    open({ words: 'x' });
    type('rss-watch-name', 'Taken');
    expect(q('rss-watch-save').disabled).toBe(true);
    type('rss-watch-name', 'Free');
    expect(q('rss-watch-save').disabled).toBe(false);
    fixture.componentInstance.form.controls.feeds.setValue([]);
    fixture.detectChanges();
    expect(q('rss-watch-save').disabled).toBe(true);
  });

  it('says what saving leads to', () => {
    open({ words: 'nothing' });
    expect(text('rss-watch-outcome')).toContain('outcome.later');
    store.options.set({ processing: true, autoDownload: false, interval: 30 });
    fixture.detectChanges();
    expect(text('rss-watch-outcome')).toContain('outcome.off');
    open({ watch: { ...watch, enabled: false } });
    expect(text('rss-watch-outcome')).toContain('outcome.paused');
  });

  describe('more conditions', () => {
    const conditions = {
      ...watch,
      episodeFilter: '2x5-;',
      onceOnly: true,
      episodes: ['2x5'],
      pauseDays: 2,
      useRegex: true,
    };
    const shown = () =>
      fixture.componentInstance['matches']().map((m) => [m.article.title, m.skipped]);

    beforeEach(() =>
      store.articles.set([article('debian S02E05'), article('debian S02E06'), article('debian')]),
    );

    it('are closed until a watch has one', () => {
      open({ words: 'x' });
      expect(q('rss-watch-more').getAttribute('aria-expanded')).toBe('false');
      q('rss-watch-more').click();
      fixture.detectChanges();
      expect(q('rss-watch-more').getAttribute('aria-expanded')).toBe('true');
      open({ watch: conditions });
      expect(q('rss-watch-more').getAttribute('aria-expanded')).toBe('true');
    });

    it('are read, shown in the preview and saved', async () => {
      open({ watch: conditions });
      expect(shown()).toEqual([
        ['debian S02E05', 'episode'],
        ['debian S02E06', null],
      ]);
      type('rss-watch-episodes', '6, 8-');
      type('rss-watch-pause', '');
      expect(shown()).toEqual([['debian S02E06', null]]);
      await save();
      expect(store.saveWatch.mock.lastCall![1]).toMatchObject({
        episodeFilter: '2x6;8-;',
        onceOnly: true,
        pauseDays: 0,
        useRegex: true,
      });
    });

    it('do not let a wrong episode or pause through', () => {
      open({ words: 'debian' });
      type('rss-watch-episodes', '5');
      expect(text('rss-watch-episodes-hint')).toContain('episodes-invalid');
      expect(q('rss-watch-save').disabled).toBe(true);
      type('rss-watch-season', '2');
      expect(q('rss-watch-save').disabled).toBe(false);
      type('rss-watch-pause', '1.5');
      expect(q('rss-watch-save').disabled).toBe(true);
    });

    it('keep a filter that qBittorrent cannot read until there is another', async () => {
      open({ watch: { ...watch, episodeFilter: '2x5' } });
      expect(text('rss-watch-episodes-hint')).toContain('episodes-strange');
      type('rss-watch-not', 'x');
      await save();
      expect(store.saveWatch.mock.lastCall![1].episodeFilter).toBe('2x5');
    });

    it('warn about a pattern that cannot be read here, but save it', () => {
      open({ watch: { ...watch, useRegex: true } });
      type('rss-watch-must', '(?>debian)');
      expect(text('rss-watch-must-hint')).toContain('regex-unreadable');
      expect(q('rss-watch-save').disabled).toBe(false);
    });

    it('say that not every match is downloaded', () => {
      store.articles.set([article('debian S02E06 720p'), article('debian S02E06 1080p')]);
      open({ watch });
      expect(text('rss-watch-outcome')).toMatch(/outcome\.now$/);
      open({ watch: { ...watch, onceOnly: true } });
      expect(text('rss-watch-outcome')).toContain('outcome.now-some');
    });
  });

  it('creates a new category first, and stays open when that or the save fails', async () => {
    open({ words: 'x' });
    fixture.componentInstance.form.controls.category.setValue('new');
    createCategory.mockRejectedValueOnce(new Error('x'));
    await save();
    expect(store.saveWatch).not.toHaveBeenCalled();
    store.saveWatch.mockResolvedValue(false);
    await save();
    expect(createCategory).toHaveBeenCalledWith('s1', 'new', '');
    expect(store.saveWatch).toHaveBeenCalled();
    expect(modal.close).not.toHaveBeenCalled();
  });
});
