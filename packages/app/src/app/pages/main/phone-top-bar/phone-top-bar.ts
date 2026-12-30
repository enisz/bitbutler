import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowDownWideShort,
  faArrowUp,
  faBars,
  faGear,
  faMagnifyingGlass,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import {
  CARD_SORT_KEYS,
  CardSortKey,
  LIST_GROUPS,
  ListGroup,
} from '../../../models/torrent-list-grid.model';
import { BackService } from '../../../services/back.service';
import { CommandBusService } from '../../../services/command-bus.service';
import { ADDED_FILTERS, AddedFilter, FilterService } from '../../../services/filter.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';

@Component({
  selector: 'app-phone-top-bar',
  imports: [FontAwesomeModule, TranslatePipe, BbBottomSheet],
  templateUrl: './phone-top-bar.html',
  styleUrl: './phone-top-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhoneTopBar {
  private readonly filterService = inject(FilterService);
  private readonly sidebarFilters = inject(SidebarFiltersService);
  private readonly commandBus = inject(CommandBusService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly listState = inject(TorrentListStateService);

  /** The hamburger was pressed. */
  public readonly menu = output<void>();

  protected readonly icons = {
    faArrowDown,
    faArrowDownWideShort,
    faArrowUp,
    faBars,
    faGear,
    faMagnifyingGlass,
    faXmark,
  };
  protected readonly keys = CARD_SORT_KEYS;
  protected readonly sort = this.listState.sort;
  protected readonly sortOpen = signal(false);
  protected readonly groupOptions = [null, ...LIST_GROUPS];
  protected readonly group = this.listState.group;
  protected readonly addedOptions = [null, ...ADDED_FILTERS];
  protected readonly added = computed(() => this.filterService.external().added ?? null);

  private readonly injector = inject(Injector);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly search = computed(() => this.filterService.external().search);
  protected readonly serverName = computed(() => this.serverStore.currentServer()?.name ?? '');

  /**
   * The search field sits behind a magnifier, in place of the server name. It stays open while it
   * holds text, so a filtered list always shows why it is filtered.
   */
  private readonly searchOpened = signal(false);
  protected readonly searchShown = computed(() => this.searchOpened() || this.search() !== '');

  constructor() {
    inject(BackService).closeWhile(this.searchShown, () => this.clearSearch());
  }

  protected openSearch(): void {
    this.searchOpened.set(true);
    afterNextRender(() => this.searchInput()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Leaving an empty field hides it again. */
  protected onSearchBlur(): void {
    if (this.search() === '') this.searchOpened.set(false);
  }

  protected clearSearch(): void {
    this.filterService.setSearch('');
    this.searchOpened.set(false);
  }

  protected onSearch(value: string): void {
    this.filterService.setSearch(value);
  }

  protected openSettings(): void {
    this.commandBus.emit({ type: 'UI_OPEN_SETTINGS' });
  }

  protected selectAdded(added: AddedFilter | null): void {
    this.sidebarFilters.setAdded(added);
    this.sortOpen.set(false);
  }

  protected selectGroup(group: ListGroup | null): void {
    void this.listState.setGroup(group);
    this.sortOpen.set(false);
  }

  protected selectSort(key: CardSortKey): void {
    void this.listState.setSort(key);
    this.sortOpen.set(false);
  }
}
