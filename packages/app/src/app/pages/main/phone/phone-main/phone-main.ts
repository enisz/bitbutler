import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faBars,
  faCheck,
  faGear,
  faMagnifyingGlass,
  faPlus,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbLogo } from '../../../../components/bb-logo/bb-logo';
import { formatBytes, formatBytesPerSec } from '../../../../pipes/format-bytes';
import { CommandBusService } from '../../../../services/command-bus.service';
import { FilterService } from '../../../../services/filter.service';
import { PlatformService } from '../../../../services/platform.service';
import { SelectionStoreService } from '../../../../services/selection-store.service';
import { ServerStateStoreService } from '../../../../services/server-state-store.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { Status } from '../../status/status';
import { PhoneActionBar } from '../phone-action-bar/phone-action-bar';
import { PhoneListStateService } from '../phone-list-state.service';
import { TorrentCardList } from '../torrent-card-list/torrent-card-list';

@Component({
  selector: 'app-phone-main',
  imports: [FontAwesomeModule, TranslatePipe, BbLogo, Status, TorrentCardList, PhoneActionBar],
  templateUrl: './phone-main.html',
  styleUrl: './phone-main.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhoneMain implements OnDestroy {
  private readonly filterService = inject(FilterService);
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly commandBus = inject(CommandBusService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly serverState = inject(ServerStateStoreService);
  private readonly listState = inject(PhoneListStateService);
  private readonly router = inject(Router);
  private readonly platform = inject(PlatformService);

  public readonly icons = {
    faArrowDown,
    faArrowUp,
    faBars,
    faCheck,
    faGear,
    faMagnifyingGlass,
    faPlus,
    faXmark,
  };

  public readonly search = computed(() => this.filterService.external().search);
  public readonly serverName = computed(() => this.serverStore.currentServer()?.name ?? '');

  // Absent until the first full update, so no line is better than a misleading "0 B free".
  public readonly freeSpace = computed(() => {
    const free = this.serverState.state()?.free_space_on_disk;
    return free === undefined || free === null ? null : formatBytes(free);
  });

  public readonly speeds = computed(() => {
    const state = this.serverState.state();
    if (!state) return null;
    return {
      down: formatBytesPerSec(state.dl_info_speed),
      up: formatBytesPerSec(state.up_info_speed),
    };
  });

  public readonly selectionMode = computed(() => this.selectionStore.selected().length > 0);
  public readonly selectedCount = computed(() => this.selectionStore.selected().length);

  public readonly drawerOpen = signal(false);

  public readonly servers = computed(() =>
    this.serverStore.servers().map((server) => {
      const url = `${server.protocol}://${server.host}:${server.port}`;
      return { id: server.id, name: server.name || url, url };
    }),
  );
  public readonly currentServerId = this.serverStore.currentServerId;

  // Re-selecting the active server must not emit: the switch handler reconnects.
  public switchServer(id: string): void {
    if (id !== this.serverStore.currentServerId()) {
      this.commandBus.emit({ type: 'UI_SERVER_SWITCH', id });
    }
    this.drawerOpen.set(false);
  }

  public onSearch(value: string): void {
    this.filterService.setSearch(value);
  }

  public openSettings(): void {
    void this.router.navigate([this.platform.settingsPath]);
  }

  public add(): void {
    this.commandBus.emit({ type: 'UI_ADD_TORRENT' });
  }

  public selectAll(): void {
    this.selectionStore.set(this.listState.items());
  }

  // The desktop grid starts empty when the window grows back, so a leftover selection would
  // make toolbar and keyboard actions hit torrents nobody can see as selected.
  public ngOnDestroy(): void {
    this.selectionStore.clear();
  }

  public clearSelection(): void {
    this.selectionStore.clear();
  }
}
