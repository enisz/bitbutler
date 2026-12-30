import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCalendarDays,
  faFilter,
  faFloppyDisk,
  faLayerGroup,
  faPenToSquare,
  faPlus,
  faSliders,
  faTrashCan,
} from '@fortawesome/free-solid-svg-icons';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbMenuSheet } from '../../../components/bb-menu-sheet/bb-menu-sheet';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { DropdownBack } from '../../../directives/dropdown-back';
import { LongPressDirective } from '../../../directives/long-press';
import { SavedFilter } from '../../../models/saved-filter.model';
import { LIST_GROUPS } from '../../../models/torrent-list-grid.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ADDED_FILTERS, FilterService } from '../../../services/filter.service';
import { PlatformService } from '../../../services/platform.service';
import { SavedFilterActionsService } from '../../../services/saved-filter-actions.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { fitToViewport } from '../../../utils/dropdown-popper';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';

/** The saved filters above the list, one click each, the date filter and the grouping. */
@Component({
  selector: 'app-saved-filter-bar',
  imports: [
    BbMenuSheet,
    BbTooltip,
    DropdownBack,
    FontAwesomeModule,
    LongPressDirective,
    NgbDropdownModule,
    NgTemplateOutlet,
    TranslatePipe,
  ],
  templateUrl: './saved-filter-bar.html',
  styleUrl: './saved-filter-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedFilterBar {
  protected readonly savedFilters = inject(SavedFiltersService);
  protected readonly sidebarFilters = inject(SidebarFiltersService);
  protected readonly actions = inject(SavedFilterActionsService);
  protected readonly listState = inject(TorrentListStateService);
  private readonly commandBus = inject(CommandBusService);
  private readonly contextMenu = inject(ContextMenuService);
  private readonly filterService = inject(FilterService);
  private readonly platform = inject(PlatformService);

  protected readonly icons = { faCalendarDays, faLayerGroup, faPlus, faSliders };
  protected readonly fitToViewport = fitToViewport;
  protected readonly isPhone = this.platform.isPhone;
  protected readonly isTouch = this.platform.isTouch;
  protected readonly totalCount = inject(TorrentStoreService).totalCount;

  protected readonly addedOptions = [null, ...ADDED_FILTERS];
  protected readonly added = computed(() => this.filterService.external().added ?? null);

  protected readonly groupOptions = [null, ...LIST_GROUPS];
  protected readonly group = this.listState.group;

  /** A phone gives the room to the list until there is something to choose from or to save. */
  protected readonly shown = computed(
    () => !this.isPhone() || this.savedFilters.filters().length > 0 || this.savedFilters.canSave(),
  );

  protected readonly menuFilter = signal<SavedFilter | null>(null);
  protected readonly sheetOpen = signal(false);
  protected readonly sheetEntries = computed(() => {
    const filter = this.menuFilter();
    return filter ? this.menuEntries(filter) : [];
  });

  protected openSheet(filter: SavedFilter): void {
    this.menuFilter.set(filter);
    this.sheetOpen.set(true);
  }

  protected manage(): void {
    this.commandBus.emit({ type: 'UI_OPEN_SETTINGS', pane: 'saved-filters' });
  }

  protected onContextMenu(filter: SavedFilter, event: MouseEvent): void {
    event.preventDefault();
    // Touch devices raise this on a long press, which already opens the sheet.
    if (this.isTouch()) return;
    this.contextMenu.openAt(event.clientX, event.clientY, { items: this.menuEntries(filter) });
  }

  /** A mouse wheel only scrolls up and down, the chips sideways. */
  protected onWheel(event: WheelEvent, chips: HTMLElement): void {
    if (event.deltaX !== 0 || chips.scrollWidth <= chips.clientWidth) return;
    event.preventDefault();
    chips.scrollLeft += event.deltaY;
  }

  private menuEntries(filter: SavedFilter): ContextMenuEntry[] {
    return [
      {
        kind: 'item',
        id: 'update',
        label: 'components.saved-filter.menu.update',
        icon: faFloppyDisk,
        disabled: !this.savedFilters.canSave(),
        action: () => void this.actions.update(filter),
      },
      {
        kind: 'item',
        id: 'rename',
        label: 'components.saved-filter.menu.rename',
        icon: faPenToSquare,
        action: () => void this.actions.rename(filter),
      },
      {
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.actions.remove([filter]),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'manage',
        label: 'components.saved-filter.menu.manage',
        icon: faFilter,
        action: () => this.manage(),
      },
    ];
  }
}
