import { CommonModule } from '@angular/common';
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
  IconDefinition,
  faArrowsSpin,
  faCircleCheck,
  faCircleDown,
  faCircleExclamation,
  faCircleMinus,
  faCirclePlay,
  faCircleStop,
  faEraser,
  faFolderOpen,
  faFolderTree,
  faHourglassHalf,
  faLink,
  faList,
  faPlay,
  faTags,
  faUpload,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbMenuSheet } from '../../../components/bb-menu-sheet/bb-menu-sheet';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { LabelKind } from '../../../models/label-color.model';
import {
  DEFAULT_SIDEBAR_SETTINGS,
  SidebarFilterGroupsOpen,
} from '../../../models/sidebar-settings.model';
import { TorrentState } from '../../../models/torrent.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { FilterService, hasExternalFilter } from '../../../services/filter.service';
import { LabelColorMenuService } from '../../../services/label-color-menu.service';
import { LabelColorsService } from '../../../services/label-colors.service';
import { PlatformService } from '../../../services/platform.service';
import { SidebarFiltersService } from '../../../services/sidebar-filters.service';
import { SidebarSettingsService } from '../../../services/sidebar-settings.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { getTrackers, normalizeTracker } from '../tracker.utils';
import {
  FilterGroupAction,
  FilterGroupComponent,
  FilterItem,
  FilterItemMenu,
} from './filter-group/filter-group';

type CountItem = { key: string; label: string; count: number };

@Component({
  selector: 'app-status',
  standalone: true,
  imports: [
    CommonModule,
    FontAwesomeModule,
    FilterGroupComponent,
    TranslatePipe,
    BbBtnContent,
    BbTooltip,
    BbMenuSheet,
  ],
  templateUrl: './status.html',
  styleUrl: './status.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Status {
  private readonly store = inject(TorrentStoreService);
  private readonly filterService = inject(FilterService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly translateService = inject(TranslateService);
  private readonly sidebarSettingsService = inject(SidebarSettingsService);
  private readonly sidebarFilters = inject(SidebarFiltersService);
  private readonly labelColors = inject(LabelColorsService);
  private readonly labelColorMenu = inject(LabelColorMenuService);
  private readonly contextMenu = inject(ContextMenuService);
  private readonly isTouch = inject(PlatformService).isTouch;
  private readonly filtersSig = this.filterService.external;
  private readonly languageChanged = toSignal(this.translateService.onLangChange);

  readonly collapsed = input(false);

  /** The user changed a filter here. */
  readonly filterChange = output<void>();

  readonly totalCount = this.store.totalCount;
  readonly countsByState = this.store.countsByState;

  private readonly sidebarSettings = toSignal(this.sidebarSettingsService.asObservable());

  readonly filterGroupsOpen = computed<SidebarFilterGroupsOpen>(
    () => this.sidebarSettings()?.filterGroupsOpen ?? DEFAULT_SIDEBAR_SETTINGS.filterGroupsOpen,
  );

  constructor() {
    void this.sidebarSettingsService
      .load()
      .then((settings) => this.sidebarFilters.restore(settings.activeFilters));
  }

  public setGroupOpen(group: keyof SidebarFilterGroupsOpen, open: boolean): void {
    const current = this.sidebarSettings();
    this.sidebarSettingsService.save({
      collapsed: current?.collapsed ?? DEFAULT_SIDEBAR_SETTINGS.collapsed,
      filterGroupsOpen: { ...this.filterGroupsOpen(), [group]: open },
      activeFilters: current?.activeFilters ?? DEFAULT_SIDEBAR_SETTINGS.activeFilters,
    });
  }

  readonly categoriesAction = computed<FilterGroupAction>(() => {
    this.languageChanged();
    return {
      label: this.translateService.instant('general.button.manage'),
      action: () => this.commandBusService.emit({ type: 'UI_MANAGE_CATEGORIES' }),
    };
  });

  readonly tagsAction = computed<FilterGroupAction>(() => {
    this.languageChanged();
    return {
      label: this.translateService.instant('general.button.manage'),
      action: () => this.commandBusService.emit({ type: 'UI_MANAGE_TAGS' }),
    };
  });

  readonly hasAnyFilter = computed(() => {
    const f = this.filtersSig();
    // The search counts too: clearing all filters empties it. So do the grid's column filters,
    // which the sidebar does not show but clearing all filters resets.
    return Object.keys(this.filterService.columns()).length > 0 || hasExternalFilter(f);
  });

  readonly icon = {
    faCircleDown,
    faUpload,
    faCircleCheck,
    faPlay,
    faCircleStop,
    faCirclePlay,
    faCircleMinus,
    faHourglassHalf,
    faCircleExclamation,
    faLink,
    faFolderOpen,
    faFolderTree,
    faTags,
    faArrowsSpin,
    faEraser,
    faList,
  };

  readonly statusItems = computed<FilterItem[]>(() => {
    this.languageChanged();
    const counts = this.countsByState();
    const sumStates = (...states: TorrentState[]) => {
      let total = 0;
      for (const s of states) total += counts[s] ?? 0;
      return total;
    };

    return [
      {
        key: 'downloading',
        label: this.translateService.instant('pages.main.status.downloading'),
        count: sumStates('downloading', 'forcedDL', 'queuedDL', 'metaDL', 'stalledDL'),
        icon: this.icon.faCircleDown,
      },
      {
        key: 'completed',
        label: this.translateService.instant('pages.main.status.completed'),
        count: sumStates(
          'uploading',
          'pausedUP',
          'stoppedUP',
          'queuedUP',
          'stalledUP',
          'checkingUP',
          'forcedUP',
        ),
        icon: this.icon.faCircleCheck,
      },
      {
        key: 'active',
        label: this.translateService.instant('pages.main.status.active'),
        count: sumStates(
          'downloading',
          'uploading',
          'forcedDL',
          'forcedUP',
          'metaDL',
          'moving',
          'allocating',
        ),
        icon: this.icon.faCirclePlay,
      },
      {
        key: 'inactive',
        label: this.translateService.instant('pages.main.status.inactive'),
        count: sumStates('queuedDL', 'queuedUP', 'stalledDL', 'stalledUP'),
        icon: this.icon.faCircleMinus,
      },
      {
        key: 'stopped',
        label: this.translateService.instant('pages.main.status.stopped'),
        count: sumStates('pausedDL', 'pausedUP', 'stoppedDL', 'stoppedUP'),
        icon: this.icon.faCircleStop,
      },
      {
        key: 'checking',
        label: this.translateService.instant('pages.main.status.checking'),
        count: sumStates('checkingDL', 'checkingUP', 'checkingResumeData'),
        icon: this.icon.faArrowsSpin,
      },
      {
        key: 'errored',
        label: this.translateService.instant('pages.main.status.errored'),
        count: sumStates('error', 'missingFiles'),
        icon: this.icon.faCircleExclamation,
      },
    ];
  });

  readonly collapsedStatusItems = computed<
    { key: string; label: string; count: number; icon: IconDefinition }[]
  >(() => {
    this.languageChanged();
    return [
      {
        key: 'all',
        label: this.translateService.instant('pages.main.status.filter-group.all'),
        count: this.totalCount(),
        icon: this.icon.faList,
      },
      ...this.statusItems().map((item) => ({ ...item, icon: item.icon as IconDefinition })),
    ];
  });

  readonly activeStatusKeys = this.sidebarFilters.statusKeys;

  public setGroup(key: string): void {
    this.sidebarFilters.toggleStatus(key);
    this.filterChange.emit();
  }

  readonly activeTrackerKeys = computed<ReadonlySet<string>>(() => this.filtersSig().trackers);

  readonly activeSavePathKeys = computed<ReadonlySet<string>>(() => this.filtersSig().savePaths);

  public setTrackerGroup(key: string): void {
    this.sidebarFilters.toggleTracker(key);
    this.filterChange.emit();
  }

  public setSavePathGroup(key: string): void {
    this.sidebarFilters.toggleSavePath(key);
    this.filterChange.emit();
  }

  readonly trackersWithCounts = computed<FilterItem[]>(() => {
    const map = new Map<string, CountItem>();

    for (const t of this.store.torrentsArray()) {
      const trackers = getTrackers(t);
      if (trackers.length === 0) {
        const key = normalizeTracker(null);
        const prev = map.get(key);
        if (prev) prev.count++;
        else map.set(key, { key, label: key, count: 1 });
        continue;
      }
      for (const tracker of trackers) {
        const key = normalizeTracker(tracker);
        const prev = map.get(key);
        if (prev) prev.count++;
        else map.set(key, { key, label: key, count: 1 });
      }
    }

    if (map.get(normalizeTracker(null))?.count === 0) {
      map.delete(normalizeTracker(null));
    }

    return [...map.values()]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((item) => ({ ...item, icon: this.icon.faLink }));
  });

  readonly savePathsWithCounts = computed<FilterItem[]>(() => {
    const map = new Map<string, CountItem>();

    for (const t of this.store.torrentsArray()) {
      const key = (t.save_path ?? '').trim() || '(none)';
      const prev = map.get(key);
      if (prev) prev.count++;
      else map.set(key, { key, label: key, count: 1 });
    }

    return [...map.values()]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((item) => ({ ...item, icon: this.icon.faFolderOpen }));
  });

  readonly categoriesWithCounts = computed<FilterItem[]>(() =>
    this.store.categoriesWithCounts().map((item) => ({
      ...item,
      icon: this.icon.faFolderTree,
      color: this.labelColors.of('category', item.key),
    })),
  );

  readonly tagsWithCounts = computed<FilterItem[]>(() =>
    this.store.tagsWithCounts().map((item) => ({
      ...item,
      icon: this.icon.faTags,
      color: this.labelColors.of('tag', item.key),
    })),
  );

  readonly activeCategoryKeys = computed<ReadonlySet<string>>(() => this.filtersSig().categories);

  readonly activeTagKeys = computed<ReadonlySet<string>>(() => this.filtersSig().tags);

  public setCategoryGroup(key: string): void {
    this.sidebarFilters.toggleCategory(key);
    this.filterChange.emit();
  }

  public setTagGroup(key: string): void {
    this.sidebarFilters.toggleTag(key);
    this.filterChange.emit();
  }

  /** The tag or category whose menu the touch sheet shows. */
  protected readonly menuLabel = signal<{ kind: LabelKind; name: string } | null>(null);
  protected readonly sheetOpen = signal(false);
  protected readonly sheetEntries = computed(() => {
    const label = this.menuLabel();
    return label ? this.labelColorMenu.entries(label.kind, [label.name]) : [];
  });

  protected openMenu(kind: LabelKind, { key, event }: FilterItemMenu): void {
    if (this.isTouch()) {
      this.menuLabel.set({ kind, name: key });
      this.sheetOpen.set(true);
      return;
    }
    this.contextMenu.openAt(event.clientX, event.clientY, {
      items: this.labelColorMenu.entries(kind, [key]),
    });
  }

  public clearAll(): void {
    this.sidebarFilters.clearAll();
    this.filterChange.emit();
  }
}
