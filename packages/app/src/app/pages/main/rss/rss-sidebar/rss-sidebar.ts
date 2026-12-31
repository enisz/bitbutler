import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCheckDouble,
  faEye,
  faEyeSlash,
  faInbox,
  faPause,
  faPen,
  faPlay,
  faRotate,
  faRss,
  faTrashCan,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbMenuSheet } from '../../../../components/bb-menu-sheet/bb-menu-sheet';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import type { RssFeed, RssScope, RssWatch } from '../../../../models/rss.model';
import {
  DEFAULT_SIDEBAR_SETTINGS,
  type SidebarFilterGroupsOpen,
} from '../../../../models/sidebar-settings.model';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { PlatformService } from '../../../../services/platform.service';
import { RssActionsService } from '../../../../services/rss-actions.service';
import { RssStoreService } from '../../../../services/rss-store.service';
import { SidebarSettingsService } from '../../../../services/sidebar-settings.service';
import { initials } from '../../../../utils/rss';
import type { ContextMenuEntry } from '../../grid/context-menu/context-menu.types';
import {
  FilterGroupComponent,
  type FilterItem,
  type FilterItemMenu,
} from '../../status/filter-group/filter-group';

const ALL_KEY = '';
/** A shorter list is seen at a glance. */
const FILTER_FROM = 6;

/** The feeds and the watches; picking one narrows the list to it. */
@Component({
  selector: 'app-rss-sidebar',
  imports: [BbMenuSheet, BbTooltip, FilterGroupComponent, FontAwesomeModule, TranslatePipe],
  templateUrl: './rss-sidebar.html',
  styles: `
    :host {
      display: block;
      font-size: 0.9375rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RssSidebar {
  protected readonly store = inject(RssStoreService);
  protected readonly actions = inject(RssActionsService);
  private readonly contextMenu = inject(ContextMenuService);
  private readonly translateService = inject(TranslateService);
  private readonly isTouch = inject(PlatformService).isTouch;

  private readonly languageChanged = toSignal(this.translateService.onLangChange);

  public readonly collapsed = input(false);
  /** Something was picked, so a drawer can close. */
  public readonly picked = output<void>();

  private readonly sidebarSettings = inject(SidebarSettingsService);
  private readonly settings = toSignal(this.sidebarSettings.asObservable());
  protected readonly groupsOpen = computed(
    () => this.settings()?.filterGroupsOpen ?? DEFAULT_SIDEBAR_SETTINGS.filterGroupsOpen,
  );
  protected readonly filterFrom = FILTER_FROM;
  protected readonly icons = { faInbox };
  protected readonly initials = initials;
  protected readonly allKey = ALL_KEY;

  protected setGroupOpen(group: keyof SidebarFilterGroupsOpen, open: boolean): void {
    void this.sidebarSettings.save({
      ...(this.settings() ?? DEFAULT_SIDEBAR_SETTINGS),
      filterGroupsOpen: { ...this.groupsOpen(), [group]: open },
    });
  }

  protected readonly feedItems = computed<FilterItem[]>(() => {
    this.languageChanged();
    const unread = this.store.unreadByFeed();
    return [
      {
        key: ALL_KEY,
        label: this.translateService.instant('pages.main.rss.all'),
        count: this.store.unreadCount(),
        icon: faInbox,
        pinned: true,
      },
      ...this.store.feeds().map((feed): FilterItem => ({
        key: feed.path,
        label: feed.name,
        count: unread.get(feed.path) ?? 0,
        icon: feed.hasError ? faTriangleExclamation : faRss,
        ...(feed.hasError ? { variant: 'danger' } : {}),
      })),
    ];
  });
  protected readonly watchItems = computed<FilterItem[]>(() => {
    this.languageChanged();
    const unread = this.store.unreadByWatch();
    return this.store.watches().map((watch) => ({
      key: watch.name,
      label: watch.name,
      count: unread.get(watch.name) ?? 0,
      icon: watch.enabled ? faEye : faEyeSlash,
      ...(watch.enabled
        ? {}
        : { note: this.translateService.instant('pages.main.rss.watch.paused') }),
    }));
  });

  protected readonly activeFeeds = computed(() => {
    const scope = this.store.scope();
    if (scope.kind === 'watch') return new Set<string>();
    return new Set([scope.kind === 'feed' ? scope.path : ALL_KEY]);
  });
  protected readonly activeWatches = computed(() => {
    const scope = this.store.scope();
    return new Set(scope.kind === 'watch' ? [scope.name] : []);
  });

  protected readonly addFeedAction = computed(() => {
    this.languageChanged();
    return {
      label: this.translateService.instant('general.button.add'),
      action: () => void this.actions.editFeed(),
    };
  });
  /** A watch looks at feeds, so without one there is nothing to add. */
  protected readonly addWatchAction = computed(() => {
    this.languageChanged();
    if (this.store.feeds().length === 0) return null;
    return {
      label: this.translateService.instant('general.button.new'),
      action: () => void this.actions.editWatch(),
    };
  });

  protected readonly sheetOpen = signal(false);
  protected readonly sheetTitle = signal('');
  protected readonly sheetEntries = signal<ContextMenuEntry[]>([]);

  protected pickFeed(key: string): void {
    this.pick(key === ALL_KEY ? { kind: 'all' } : { kind: 'feed', path: key });
  }

  protected pickWatch(name: string): void {
    this.pick({ kind: 'watch', name });
  }

  private pick(scope: RssScope): void {
    this.store.select(scope);
    this.picked.emit();
  }

  protected openFeedMenu(menu: FilterItemMenu): void {
    const feed = this.store.feeds().find(({ path }) => path === menu.key);
    if (feed) this.openMenu(menu, feed.name, this.feedEntries(feed));
  }

  protected openWatchMenu(menu: FilterItemMenu): void {
    const watch = this.store.watches().find(({ name }) => name === menu.key);
    if (watch) this.openMenu(menu, watch.name, this.watchEntries(watch));
  }

  private openMenu({ event }: FilterItemMenu, title: string, entries: ContextMenuEntry[]): void {
    if (this.isTouch()) {
      this.sheetTitle.set(title);
      this.sheetEntries.set(entries);
      this.sheetOpen.set(true);
      return;
    }
    this.contextMenu.openAt(event.clientX, event.clientY, { items: entries });
  }

  private feedEntries(feed: RssFeed): ContextMenuEntry[] {
    const articles = this.store.articles().filter((article) => article.feed.path === feed.path);
    return [
      {
        kind: 'item',
        id: 'refresh',
        label: 'general.button.refresh',
        icon: faRotate,
        action: () => void this.store.refresh([feed]),
      },
      {
        kind: 'item',
        id: 'read',
        label: 'pages.main.rss.read-all',
        icon: faCheckDouble,
        disabled: articles.every((article) => article.isRead),
        action: () => void this.store.markRead(articles),
      },
      {
        kind: 'item',
        id: 'rename',
        label: 'pages.main.rss.rename',
        icon: faPen,
        action: () => void this.actions.editFeed(feed),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.actions.removeFeed(feed),
      },
    ];
  }

  private watchEntries(watch: RssWatch): ContextMenuEntry[] {
    return [
      {
        kind: 'item',
        id: 'edit',
        label: 'general.button.edit',
        icon: faPen,
        action: () => void this.actions.editWatch(watch),
      },
      {
        kind: 'item',
        id: 'toggle',
        label: watch.enabled ? 'pages.main.rss.watch.pause' : 'pages.main.rss.watch.resume',
        icon: watch.enabled ? faPause : faPlay,
        action: () => void this.store.setWatchEnabled(watch, !watch.enabled),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.actions.removeWatch(watch),
      },
    ];
  }
}
