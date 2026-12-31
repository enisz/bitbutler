import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { RssFeed, RssScope, RssWatch } from '../../../../models/rss.model';
import { DEFAULT_SIDEBAR_SETTINGS } from '../../../../models/sidebar-settings.model';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { PlatformService } from '../../../../services/platform.service';
import { RssActionsService } from '../../../../services/rss-actions.service';
import { RssStoreService } from '../../../../services/rss-store.service';
import { SidebarSettingsService } from '../../../../services/sidebar-settings.service';
import type { ContextMenuEntry } from '../../grid/context-menu/context-menu.types';
import { RssSidebar } from './rss-sidebar';

const feed = (path: string, hasError = false): RssFeed => ({
  path,
  name: path,
  url: path,
  isLoading: false,
  hasError,
});

describe('RssSidebar', () => {
  let fixture: ComponentFixture<RssSidebar>;
  const openAt = vi.fn();
  const actions = {
    editFeed: vi.fn(),
    editWatch: vi.fn(),
    removeFeed: vi.fn(),
    removeWatch: vi.fn(),
  };
  const watch = { name: 'W', enabled: false } as RssWatch;
  const store = {
    feeds: signal<RssFeed[]>([]),
    articles: signal([]),
    watches: signal([watch]),
    unreadCount: signal(3),
    unreadByFeed: signal(new Map([['A', 3]])),
    unreadByWatch: signal(new Map([['W', 1]])),
    scope: signal<RssScope>({ kind: 'all' }),
    select: vi.fn(),
    refresh: vi.fn(),
    setWatchEnabled: vi.fn(),
  };
  const saveSettings = vi.fn();
  const items = (group: string): HTMLButtonElement[] => [
    ...fixture.nativeElement.querySelectorAll(`[data-testid="${group}"] .list-group-item`),
  ];
  const run = (id: string) => {
    const entries = openAt.mock.lastCall![2].items as ContextMenuEntry[];
    const entry = entries.find((e) => e.kind === 'item' && e.id === id);
    if (entry?.kind === 'item' && typeof entry.action === 'function') entry.action();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    store.feeds.set([feed('A'), feed('B', true)]);
    store.scope.set({ kind: 'all' });
    TestBed.configureTestingModule({
      imports: [RssSidebar],
      providers: [
        { provide: RssStoreService, useValue: store },
        { provide: RssActionsService, useValue: actions },
        {
          provide: SidebarSettingsService,
          useValue: { asObservable: () => of(DEFAULT_SIDEBAR_SETTINGS), save: saveSettings },
        },
        { provide: ContextMenuService, useValue: { openAt } },
        { provide: PlatformService, useValue: { isTouch: signal(false) } },
      ],
    });
    fixture = TestBed.createComponent(RssSidebar);
    fixture.detectChanges();
  });

  it('selects all articles, a feed or a watch, one at a time', () => {
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    expect(items('rss-feeds').map((i) => i.classList.contains('active'))).toEqual([
      true,
      false,
      false,
    ]);
    items('rss-feeds')[1].click();
    expect(store.select).toHaveBeenLastCalledWith({ kind: 'feed', path: 'A' });
    items('rss-watches')[0].click();
    expect(store.select).toHaveBeenLastCalledWith({ kind: 'watch', name: 'W' });
    items('rss-feeds')[0].click();
    expect(store.select).toHaveBeenLastCalledWith({ kind: 'all' });
    expect(picked).toHaveBeenCalledTimes(3);

    store.scope.set({ kind: 'watch', name: 'W' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.active')).toHaveLength(1);
  });

  it('counts the feeds, marks one with an error and a paused watch', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="rss-feeds"]')?.textContent).toContain('(2)');
    expect(items('rss-feeds')[2].classList).toContain('bb-variant-danger');
    expect(items('rss-watches')[0].textContent).toContain('pages.main.rss.watch.paused');
  });

  it('offers a new watch only when there is a feed to look at', () => {
    const links = () => fixture.nativeElement.querySelectorAll('.btn-link');
    expect(links()).toHaveLength(2);
    links()[0].click();
    expect(actions.editFeed).toHaveBeenCalledWith();
    links()[1].click();
    expect(actions.editWatch).toHaveBeenCalledWith();
    store.feeds.set([]);
    fixture.detectChanges();
    expect(links()).toHaveLength(1);
  });

  it('keeps the feeds and watches as tiles when it is collapsed', () => {
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();
    const tiles = [...fixture.nativeElement.querySelectorAll('.bb-rail__item')] as HTMLElement[];
    expect(tiles.map((tile) => tile.textContent?.trim())).toEqual(['', 'A3', 'B', 'W']);
    expect(tiles.map((tile) => tile.classList.contains('active'))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(tiles[2].classList).toContain('bb-rail__item--danger');
    expect(tiles[3].classList).toContain('bb-rail__item--paused');
    tiles[1].click();
    expect(store.select).toHaveBeenLastCalledWith({ kind: 'feed', path: 'A' });
    tiles[3].click();
    expect(store.select).toHaveBeenLastCalledWith({ kind: 'watch', name: 'W' });
    tiles[1].dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    run('rename');
    expect(actions.editFeed).toHaveBeenCalledWith(store.feeds()[0]);
  });

  it('remembers a closed group, and offers a filter for a long list', () => {
    fixture.nativeElement.querySelector('[data-testid="rss-feeds"] .bb-group-header').click();
    expect(saveSettings).toHaveBeenCalledWith({
      ...DEFAULT_SIDEBAR_SETTINGS,
      filterGroupsOpen: { ...DEFAULT_SIDEBAR_SETTINGS.filterGroupsOpen, rssFeeds: false },
    });
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });

  it('has a menu for a feed and for a watch, but not for all articles', () => {
    const rightClick = (item: HTMLElement) =>
      item.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
    rightClick(items('rss-feeds')[0]);
    expect(openAt).not.toHaveBeenCalled();
    rightClick(items('rss-feeds')[1]);
    run('refresh');
    expect(store.refresh).toHaveBeenCalledWith([store.feeds()[0]]);
    run('rename');
    expect(actions.editFeed).toHaveBeenCalledWith(store.feeds()[0]);
    run('delete');
    expect(actions.removeFeed).toHaveBeenCalledWith(store.feeds()[0]);
    rightClick(items('rss-watches')[0]);
    run('toggle');
    expect(store.setWatchEnabled).toHaveBeenCalledWith(watch, true);
    run('delete');
    expect(actions.removeWatch).toHaveBeenCalledWith(watch);
  });
});
