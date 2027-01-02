import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faBars,
  faCaretDown,
  faChevronRight,
  faPlus,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription, map } from 'rxjs';
import { BbLogo } from '../../components/bb-logo/bb-logo';
import { BbMenuSheet } from '../../components/bb-menu-sheet/bb-menu-sheet';
import { ToastAnchor } from '../../directives/toast-anchor';
import { MainView } from '../../models/main-view.model';
import { DEFAULT_SIDEBAR_SETTINGS } from '../../models/sidebar-settings.model';
import { Maindata } from '../../models/torrent.model';
import { BackService } from '../../services/back.service';
import { CommandBusService } from '../../services/command-bus.service';
import { MainViewService } from '../../services/main-view.service';
import { ModalLauncherService } from '../../services/modal-launcher.service';
import { PlatformService } from '../../services/platform.service';
import { QbPollingService } from '../../services/qb-polling.service';
import { RssStoreService } from '../../services/rss-store.service';
import { ServerStateStoreService } from '../../services/server-state-store.service';
import { ServerStoreService } from '../../services/server-store.service';
import { SidebarFiltersService } from '../../services/sidebar-filters.service';
import { SidebarSettingsService } from '../../services/sidebar-settings.service';
import { SpeedHistoryService } from '../../services/speed-history.service';
import { ThemeService } from '../../services/theme.service';
import { TorrentListStateService } from '../../services/torrent-list-state.service';
import { TorrentNotesService } from '../../services/torrent-notes.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { observeWidth } from '../../utils/observe-width';
import { addTorrentEntries } from './add-torrent-entries';
import { ButtonBar } from './button-bar/button-bar';
import { CardSort } from './card-sort/card-sort';
import { TorrentCardList } from './cards/torrent-card-list/torrent-card-list';
import { ContextMenuEntry } from './grid/context-menu/context-menu.types';
import { Grid } from './grid/grid';
import { Overview } from './overview/overview';
import { OverviewTopBar } from './overview/overview-top-bar/overview-top-bar';
import { PhoneStatusBar } from './phone-status-bar/phone-status-bar';
import { PhoneTopBar } from './phone-top-bar/phone-top-bar';
import { Rss } from './rss/rss';
import { RssSidebar } from './rss/rss-sidebar/rss-sidebar';
import { RssTopBar } from './rss/rss-top-bar/rss-top-bar';
import { SavedFilterBar } from './saved-filter-bar/saved-filter-bar';
import { SelectionActionBar } from './selection-action-bar/selection-action-bar';
import { SelectionHeader } from './selection-header/selection-header';
import { ServerState } from './server-state/server-state';
import { SpecialFilterBar } from './special-filter-bar/special-filter-bar';
import { Status } from './status/status';
import { ViewNav } from './view-nav/view-nav';

/** The sidebar stays docked only on a page wider than this; below it, it is a drawer. */
const DOCKED_SIDEBAR_MIN_WIDTH = 1000;

@Component({
  selector: 'app-main',
  imports: [
    BbMenuSheet,
    ToastAnchor,
    Grid,
    Status,
    ButtonBar,
    BbLogo,
    ServerState,
    FontAwesomeModule,
    TranslatePipe,
    TorrentCardList,
    CardSort,
    PhoneTopBar,
    PhoneStatusBar,
    SelectionHeader,
    SelectionActionBar,
    Overview,
    OverviewTopBar,
    Rss,
    RssSidebar,
    RssTopBar,
    SavedFilterBar,
    SpecialFilterBar,
    ViewNav,
  ],
  templateUrl: './main.html',
  styleUrl: './main.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class Main implements OnDestroy {
  private readonly qbPollingService = inject(QbPollingService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly torrentNotes = inject(TorrentNotesService);
  private readonly themeService = inject(ThemeService);
  private readonly sidebarSettingsService = inject(SidebarSettingsService);
  private pollSub: Subscription | null = null;
  public currentServer = this.serverStoreService.currentServer;

  private readonly commandBus = inject(CommandBusService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly modalService = inject(NgbModal);
  private readonly listState = inject(TorrentListStateService);
  private readonly width = observeWidth(inject<ElementRef<HTMLElement>>(ElementRef));

  public readonly icons = { faBars, faCaretDown, faChevronRight, faPlus, faXmark };
  private readonly platform = inject(PlatformService);
  public readonly isPhone = this.platform.isPhone;
  public readonly view = this.listState.view;
  public readonly selectionMode = this.listState.selectionMode;

  public readonly mainView = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('view') as MainView)),
    { requireSync: true },
  );
  public readonly onList = computed(() => this.mainView() === 'torrent-list');
  public readonly onRss = computed(() => this.mainView() === 'rss');

  // A width of 0 means "not laid out yet": stay docked rather than flash the drawer.
  public readonly isDrawer = computed(
    () => this.isPhone() || (this.width() > 0 && this.width() <= DOCKED_SIDEBAR_MIN_WIDTH),
  );
  public readonly drawerOpen = signal(false);

  private readonly sidebarSettings = toSignal(this.sidebarSettingsService.asObservable());
  public readonly sidebarCollapsed = computed(
    () => !this.isDrawer() && (this.sidebarSettings()?.collapsed ?? false),
  );

  /** With a dialog open the key is for that one; the drawer below it stays. */
  protected onEscape(): void {
    if (!this.modalService.hasOpenModals()) this.closeDrawer();
  }

  public closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  public showList(): void {
    this.commandBus.emit({ type: 'UI_VIEW_SELECT', viewId: 'torrent-list' });
  }

  /** The server name in the sidebar header was pressed. */
  public async openServerPicker(): Promise<void> {
    const { ServerPicker } = await import('../../modals/server-picker/server-picker');
    this.modalLauncher.open(ServerPicker, { kind: 'form' }).result.catch(() => {});
  }

  /** The phone's + button asks what to add first. */
  public readonly addSheetOpen = signal(false);
  public readonly addEntries: ContextMenuEntry[] = addTorrentEntries(
    this.platform.can('localFileSystem'),
  ).map(({ mode, label, icon }) => ({
    kind: 'item',
    id: `add-${mode}`,
    label,
    icon,
    action: { type: 'UI_ADD_TORRENT', mode },
  }));

  public toggleSidebar(): void {
    const current = this.sidebarSettings();
    this.sidebarSettingsService.save({
      collapsed: !(current?.collapsed ?? false),
      filterGroupsOpen: current?.filterGroupsOpen ?? DEFAULT_SIDEBAR_SETTINGS.filterGroupsOpen,
      activeFilters: current?.activeFilters ?? DEFAULT_SIDEBAR_SETTINGS.activeFilters,
    });
  }

  readonly theme = this.themeService.effectiveMode;
  private readonly serverStateStore = inject(ServerStateStoreService);
  readonly serverState = this.serverStateStore.state;
  private readonly speedHistory = inject(SpeedHistoryService);
  readonly connectionStatus = computed(() => this.serverState()?.connection_status || 'offline');
  // The dot reports the link to the server first; qBittorrent's own network status only counts
  // while the link is up.
  readonly statusDotClass = computed(() =>
    this.qbPollingService.linkState() === 'reconnecting' ? 'reconnecting' : this.connectionStatus(),
  );
  private readonly _pollEffect = effect((onCleanup) => {
    const serverId = this.serverStoreService.currentServerId();

    this.pollSub?.unsubscribe();
    this.pollSub = null;
    this.serverStateStore.useServer(serverId);
    this.speedHistory.useServer(serverId);

    if (!serverId) return;

    const sub = new Subscription();
    this.pollSub = sub;

    sub.add(
      this.qbPollingService.startMaindataPolling(serverId).subscribe((data: Maindata) => {
        this.torrentStore.applyMaindata(data);
        if (data.full_update) this.pruneNotes(serverId, data);
        this.serverStateStore.merge(data.server_state);
        this.speedHistory.add(
          untracked(this.serverState),
          this.qbPollingService.getPollingInterval(),
        );
      }),
    );

    onCleanup(() => sub.unsubscribe());
  });

  private pruneNotes(serverId: string, data: Maindata): void {
    this.torrentNotes
      .prune(new Set(Object.keys(data.torrents ?? {})), serverId)
      .catch((error: unknown) => console.error('Failed to clean up the notes', error));
  }

  // A docked sidebar has nothing to close, and it must not reappear open later.
  private readonly _dockEffect = effect(() => {
    if (!this.isDrawer()) this.drawerOpen.set(false);
  });

  private readonly mainViewService = inject(MainViewService);
  private readonly _lastViewEffect = effect(() => this.mainViewService.last.set(this.mainView()));

  // The menu commands act on the selection, which nobody sees outside the list.
  private readonly _selectionEffect = effect(() => {
    if (!this.onList()) untracked(() => this.listState.clearSelection());
  });

  constructor() {
    const back = inject(BackService);
    back.closeWhile(
      () => !this.onList(),
      () => this.showList(),
    );
    back.closeWhile(this.selectionMode, () => this.listState.clearSelection());
    back.closeWhile(this.drawerOpen, () => this.closeDrawer());
    inject(RssStoreService).connect(this.onRss);
    void inject(SidebarFiltersService).load();
    this.serverStoreService.refresh();
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
    this.pollSub = null;
  }
}
