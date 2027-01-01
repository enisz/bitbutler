import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faEllipsis,
  faFileExport,
  faPenToSquare,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { SavedFilter } from '../../../models/saved-filter.model';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { ContextMenuService } from '../../../services/context-menu.service';
import { PlatformService } from '../../../services/platform.service';
import { SavedFilterActionsService } from '../../../services/saved-filter-actions.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { summarizeFilter } from '../../../utils/saved-filter-summary';
import { BbActionBar } from '../../bb-action-bar/bb-action-bar';
import { BbAction } from '../../bb-action-bar/bb-action-bar.model';
import { BbBtnContent } from '../../bb-btn-content/bb-btn-content';
import { BbMenuSheet } from '../../bb-menu-sheet/bb-menu-sheet';
import { ManagerList } from '../manager-list/manager-list';
import { usageKey } from '../usage';

export interface SavedFilterRow {
  filter: SavedFilter;
  summary: string;
  count: number;
}

/** The current server's saved filters. What they contain is changed above the torrent list. */
@Component({
  selector: 'app-saved-filters-manager',
  imports: [
    ManagerList,
    BbActionBar,
    BbBtnContent,
    BbMenuSheet,
    BbTooltip,
    FontAwesomeModule,
    TranslatePipe,
  ],
  templateUrl: './saved-filters-manager.html',
  styleUrl: '../manager-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedFiltersManager {
  private readonly savedFilters = inject(SavedFiltersService);
  private readonly actions = inject(SavedFilterActionsService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly translateService = inject(TranslateService);
  private readonly languageChanged = toSignal(this.translateService.onLangChange);
  private readonly platform = inject(PlatformService);
  protected readonly isTouch = this.platform.isTouch;
  protected readonly icons = { faEllipsis, faTrashCan };
  protected readonly usageKey = usageKey;

  public readonly selected = signal<SavedFilterRow[]>([]);

  public readonly rows = computed<SavedFilterRow[]>(() => {
    this.languageChanged();
    const counts = this.savedFilters.counts();
    return this.savedFilters.filters().map((filter) => ({
      filter,
      summary: summarizeFilter(filter.content, this.translateService)
        .map(({ label, value }) => `${label}: ${value}`)
        .join(' · '),
      count: counts.get(filter.id) ?? 0,
    }));
  });

  public readonly trackBy = (row: SavedFilterRow): string => row.filter.id;
  public readonly matches = (row: SavedFilterRow, text: string): boolean =>
    `${row.filter.name} ${row.summary}`.toLowerCase().includes(text.toLowerCase());

  /** The filter whose menu the touch sheet shows. */
  public readonly menuRow = signal<SavedFilterRow | null>(null);
  public readonly sheetOpen = signal(false);
  public readonly sheetEntries = computed(() => {
    const row = this.menuRow();
    return row ? this.menuEntries([row]) : [];
  });

  protected readonly selectionActions: BbAction[] = [
    {
      id: 'cancel',
      labelKey: 'general.button.cancel',
      icon: faXmark,
      run: () => this.selected.set([]),
    },
    {
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      run: () => this.deleteSelected(),
    },
  ];

  public rename(row: SavedFilterRow): void {
    void this.actions.rename(row.filter);
  }

  public move(row: SavedFilterRow, to: number): void {
    void this.actions.move(row.filter, to);
  }

  public deleteSelected(): void {
    void this.actions.remove(this.selected().map((row) => row.filter));
  }

  public onContextMenu({ items, event }: { items: SavedFilterRow[]; event: MouseEvent }): void {
    this.contextMenuService.openAt(event.clientX, event.clientY, {
      items: this.menuEntries(items),
    });
  }

  /** The row's ⋯: a context menu under the button with a mouse, the menu sheet on touch. */
  public openMenu(row: SavedFilterRow, event: MouseEvent): void {
    event.stopPropagation();
    if (this.isTouch()) {
      this.menuRow.set(row);
      this.sheetOpen.set(true);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.contextMenuService.openAt(rect.left, rect.bottom, { items: this.menuEntries([row]) });
  }

  /** Moving is here too, for the keyboard and for screen readers. */
  public menuEntries(items: SavedFilterRow[]): ContextMenuEntry[] {
    const entries: ContextMenuEntry[] = [];
    if (items.length === 1) {
      const [row] = items;
      const index = this.savedFilters.filters().findIndex(({ id }) => id === row.filter.id);
      entries.push(
        {
          kind: 'item',
          id: 'rename',
          label: 'components.saved-filter.menu.rename',
          icon: faPenToSquare,
          action: () => this.rename(row),
        },
        ...(this.platform.can('torrentArchive')
          ? [
              {
                kind: 'item' as const,
                id: 'export',
                label: 'components.saved-filter.menu.export',
                icon: faFileExport,
                action: () => this.actions.exportTorrents(row.filter),
              },
            ]
          : []),
        {
          kind: 'item',
          id: 'up',
          label: 'pages.main.grid.context-menu.item.move-up',
          icon: faArrowUp,
          disabled: index <= 0,
          action: () => this.move(row, index - 1),
        },
        {
          kind: 'item',
          id: 'down',
          label: 'pages.main.grid.context-menu.item.move-down',
          icon: faArrowDown,
          disabled: index === this.savedFilters.filters().length - 1,
          action: () => this.move(row, index + 1),
        },
      );
    }
    entries.push({
      kind: 'item',
      id: 'delete',
      label: 'general.button.delete',
      icon: faTrashCan,
      variant: 'danger',
      action: () => void this.actions.remove(items.map((row) => row.filter)),
      hint: 'Del',
    });
    return entries;
  }
}
