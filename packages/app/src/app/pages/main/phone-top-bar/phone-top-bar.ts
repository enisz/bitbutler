import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowDownWideShort,
  faArrowUp,
  faBars,
  faGear,
  faMagnifyingGlass,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { CARD_SORT_KEYS, CardSortKey } from '../../../models/torrent-list-grid.model';
import { formatBytes } from '../../../pipes/format-bytes';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService } from '../../../services/filter.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { ServerStoreService } from '../../../services/server-store.service';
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
  private readonly commandBus = inject(CommandBusService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly serverState = inject(ServerStateStoreService);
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
  };
  protected readonly keys = CARD_SORT_KEYS;
  protected readonly sort = this.listState.sort;
  protected readonly sortOpen = signal(false);

  protected readonly search = computed(() => this.filterService.external().search);
  protected readonly serverName = computed(() => this.serverStore.currentServer()?.name ?? '');

  // Absent until the first full update, so no line is better than a misleading "0 B free".
  protected readonly freeSpace = computed(() => {
    const free = this.serverState.state()?.free_space_on_disk;
    return free === undefined || free === null ? null : formatBytes(free);
  });

  protected onSearch(value: string): void {
    this.filterService.setSearch(value);
  }

  protected openSettings(): void {
    this.commandBus.emit({ type: 'UI_OPEN_SETTINGS' });
  }

  protected selectSort(key: CardSortKey): void {
    void this.listState.setSort(key);
    this.sortOpen.set(false);
  }
}
