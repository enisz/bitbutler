import {
  CdkVirtualScrollViewport,
  ScrollingModule,
  VIRTUAL_SCROLL_STRATEGY,
} from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faCheck, faEllipsis } from '@fortawesome/free-solid-svg-icons';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, firstValueFrom } from 'rxjs';
import { BbHighlight } from '../../../../components/bb-highlight/bb-highlight';
import { BbNoteIcon } from '../../../../components/bb-note-icon/bb-note-icon';
import { BbProgress } from '../../../../components/bb-progress/bb-progress';
import { formatProgressPercent } from '../../../../components/bb-progress/format-progress-percent';
import { variantForTorrentState } from '../../../../components/bb-progress/torrent-state-variant';
import { LongPressDirective } from '../../../../directives/long-press';
import { Torrent } from '../../../../models/torrent.model';
import { formatBytes, formatBytesPerSec } from '../../../../pipes/format-bytes';
import { CommandBusService } from '../../../../services/command-bus.service';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { FilterService } from '../../../../services/filter.service';
import { PlatformService } from '../../../../services/platform.service';
import { SelectionStoreService } from '../../../../services/selection-store.service';
import { TorrentListGridSettingsService } from '../../../../services/torrent-list-grid.settings.service';
import { ListRow, TorrentListStateService } from '../../../../services/torrent-list-state.service';
import { TorrentStoreService } from '../../../../services/torrent-store.service';
import { MixedSizeScrollStrategy } from '../../../../utils/mixed-size-scroll-strategy';
import { StateKind, stateKind } from '../../../../utils/state-kind';
import { GridContextMenuService } from '../../grid/context-menu/grid-context-menu.service';
import { GridKeyboardNavService } from '../../grid/grid-keyboard-nav.service';
import { TorrentGroupHeader } from '../../torrent-group-header/torrent-group-header';
import { withoutGridOnly } from '../card-more.utils';

export const CARD_ITEM_SIZE = 96;
export const GROUP_ITEM_SIZE = 44;

/** qBittorrent reports this ETA when it cannot estimate one. */
const ETA_INFINITE = 8640000;

export function etaLabel(torrent: Pick<Torrent, 'eta'>): string {
  const eta = torrent.eta ?? 0;
  if (eta >= ETA_INFINITE) return '∞';
  if (eta <= 0) return '';
  const days = Math.floor(eta / 86400);
  const hours = Math.floor((eta % 86400) / 3600);
  const minutes = Math.floor((eta % 3600) / 60);
  const seconds = eta % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

/**
 * The cards view of the torrent list. With a mouse it selects like the grid (click, Ctrl, Shift,
 * double click, right click); on touch a tap opens the details and a long press starts selecting.
 */
@Component({
  selector: 'app-torrent-card-list',
  imports: [
    ScrollingModule,
    NgTemplateOutlet,
    TranslatePipe,
    FontAwesomeModule,
    BbHighlight,
    BbNoteIcon,
    BbProgress,
    LongPressDirective,
    TorrentGroupHeader,
  ],
  providers: [
    GridKeyboardNavService,
    MixedSizeScrollStrategy,
    { provide: VIRTUAL_SCROLL_STRATEGY, useExisting: MixedSizeScrollStrategy },
  ],
  host: {
    '(window:keydown)': 'onKeyDown($event)',
    '(window:keyup)': 'keyboardNav.onKeyUp($event)',
  },
  templateUrl: './torrent-card-list.html',
  styleUrl: './torrent-card-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentCardList implements OnDestroy {
  private readonly listState = inject(TorrentListStateService);
  private readonly filterService = inject(FilterService);
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly commandBus = inject(CommandBusService);
  private readonly contextMenu = inject(ContextMenuService);
  private readonly torrentMenu = inject(GridContextMenuService);
  private readonly settingsService = inject(TorrentListGridSettingsService);
  private readonly injector = inject(Injector);
  private readonly modalService = inject(NgbModal);

  // The grid's hotkeys; without a grid, rename opens its dialog.
  protected readonly keyboardNav = inject(GridKeyboardNavService);

  public readonly icons = { faCheck, faEllipsis };
  public readonly isTouch = inject(PlatformService).isTouch;

  public readonly rows = this.listState.rows;
  /** The torrents of the rows, which the selection and the keyboard work on. */
  public readonly items = this.listState.shown;
  public readonly itemSize = CARD_ITEM_SIZE;
  public readonly groupSize = GROUP_ITEM_SIZE;
  public readonly isPrimed = this.torrentStore.isPrimed;
  public readonly totalCount = this.torrentStore.totalCount;
  protected readonly search = computed(() => this.filterService.external().search);
  public readonly hasSearch = computed(() => this.filterService.external().search.length > 0);

  public readonly selectionMode = this.listState.selectionMode;
  private readonly selectedSet = computed(() => new Set(this.selectionStore.selectedHashes()));

  /** Where a Shift+click or Shift+arrow range starts. */
  private anchorHash: string | null = null;
  /** The card the arrow keys move from: the last clicked or reached one. */
  private leadHash: string | null = null;

  // Torrents that leave the list (deleted elsewhere, or hidden by a filter) must not stay
  // selected: a bulk action only touches what the user can see. The selection must also point at
  // the newest torrent objects so the action menu reads fresh state.
  private readonly _pruneSelectionEffect = effect(() => {
    const visible = new Set(this.items().map((t) => t.hash));
    // Read untracked: this effect writes the selection, so tracking it would loop forever.
    const selected = untracked(() => this.selectionStore.selected());
    if (selected.length === 0) return;
    const hashes = selected.map((t) => t.hash).filter((hash) => visible.has(hash));
    this.selectionStore.setByHashes(hashes);
  });

  private readonly scrollStrategy = inject(MixedSizeScrollStrategy);
  private readonly _rowSizesEffect = effect(() =>
    this.scrollStrategy.setSizes(
      this.rows().map((row) => (row.group ? GROUP_ITEM_SIZE : CARD_ITEM_SIZE)),
    ),
  );

  private readonly viewport = viewChild(CdkVirtualScrollViewport);

  // An added torrent that already exists: select it and bring it into view, if the list shows
  // it. A filter that hides it is the user's and stays.
  private readonly _revealSubscription = this.commandBus.commands$
    .pipe(
      filter(
        (cmd): cmd is { type: 'UI_SCROLL_TO_TORRENT'; hash: string } =>
          cmd.type === 'UI_SCROLL_TO_TORRENT',
      ),
      takeUntilDestroyed(),
    )
    .subscribe(async ({ hash }) => {
      if (!this.items().some((t) => t.hash === hash)) {
        // In a closed group, or hidden by a filter.
        const torrent = this.listState.items().find((t) => t.hash === hash);
        if (!torrent) return;
        await this.listState.openGroupOf(torrent);
        // The opened rows have to be there to scroll to them.
        await new Promise<void>((resolve) =>
          afterNextRender({ read: () => resolve() }, { injector: this.injector }),
        );
      }
      this.selectionStore.setByHashes([hash]);
      this.anchorHash = hash;
      this.leadHash = hash;
      this.viewport()?.scrollToIndex(this.rowIndex(hash));
    });

  public readonly trackByRow = (_index: number, row: ListRow): string =>
    row.group ? `group:${row.group.key}` : row.torrent.hash;

  public toggleGroup(key: string): void {
    void this.listState.toggleGroup(key);
  }

  public isSelected(hash: string): boolean {
    return this.selectedSet().has(hash);
  }

  // The grid starts with nothing selected when it takes over, so a leftover selection would make
  // toolbar and keyboard actions hit torrents nobody can see as selected.
  public ngOnDestroy(): void {
    this.selectionStore.clear();
  }

  public selectAll(): void {
    this.listState.selectAll();
  }

  public clearSelection(): void {
    this.listState.clearSelection();
  }

  public onClick(torrent: Torrent, event: MouseEvent): void {
    if (this.isTouch()) {
      if (this.selectionMode()) this.toggle(torrent);
      else this.openDetails(torrent);
      return;
    }
    this.leadHash = torrent.hash;
    if (event.shiftKey && this.selectRange(torrent)) return;
    if (event.ctrlKey || event.metaKey) this.toggle(torrent);
    else this.selectionStore.set(torrent);
    this.anchorHash = torrent.hash;
  }

  /**
   * The list hotkeys, and on desktop the operating system like navigation the grid has: arrows,
   * Shift+arrows, Home/End, PageUp/PageDown and Ctrl+A. Ctrl+arrows stay the queue hotkeys.
   */
  public onKeyDown(event: KeyboardEvent): void {
    this.keyboardNav.onKeyDown(event);
    if (event.defaultPrevented || this.isTouch() || this.modalService.hasOpenModals()) return;
    if (event.altKey || isKeyboardOwner(event.target)) return;

    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && !event.shiftKey && event.code === 'KeyA') {
      event.preventDefault();
      this.selectAll();
      return;
    }
    if (ctrl && !event.shiftKey) return;

    const items = this.items();
    const selected = this.selectedSet();
    const leadIndex = selected.size === 0 ? -1 : this.leadIndex(items, selected);
    const next =
      leadIndex < 0
        ? edgeIndex(event.code, items.length)
        : nextIndex(event.code, leadIndex, items.length, this.pageSize());
    if (next === null || next === leadIndex) return;

    event.preventDefault();
    const target = items[next];
    if (event.shiftKey && leadIndex >= 0) {
      let from = items.findIndex((t) => t.hash === this.anchorHash);
      if (from < 0) {
        from = leadIndex;
        this.anchorHash = items[leadIndex].hash;
      }
      const range = items.slice(Math.min(from, next), Math.max(from, next) + 1);
      const kept = ctrl ? this.selectionStore.selected().filter((t) => !range.includes(t)) : [];
      this.selectionStore.set([...kept, ...range]);
    } else {
      this.selectionStore.set(target);
      this.anchorHash = target.hash;
    }
    this.leadHash = target.hash;
    this.scrollIntoView(target.hash);
  }

  public async onDoubleClick(torrent: Torrent): Promise<void> {
    if (this.isTouch()) return;
    await this.runDoubleClickAction(torrent);
  }

  public onLongPress(torrent: Torrent): void {
    if (this.selectionMode()) this.toggle(torrent);
    else this.selectionStore.set(torrent);
  }

  public async onContextMenu(torrent: Torrent, event: MouseEvent): Promise<void> {
    event.preventDefault();
    // Touch devices raise this on a long press, which already starts selection mode.
    if (this.isTouch()) return;
    await this.openMenu(torrent, event.clientX, event.clientY);
  }

  public async onMenuButton(torrent: Torrent, event: MouseEvent): Promise<void> {
    event.stopPropagation();
    await this.openMenu(torrent, event.clientX, event.clientY);
  }

  private async openMenu(torrent: Torrent, x: number, y: number): Promise<void> {
    if (!this.isSelected(torrent.hash)) {
      this.selectionStore.set(torrent);
      this.anchorHash = torrent.hash;
      this.leadHash = torrent.hash;
    }
    const entries = await this.torrentMenu.buildTorrentMenu({
      row: torrent,
      selected: this.selectionStore.selected(),
      rowPinned: null,
    });
    this.contextMenu.openAt(x, y, { items: withoutGridOnly(entries) });
  }

  private async runDoubleClickAction(torrent: Torrent): Promise<void> {
    const settings = await firstValueFrom(this.settingsService.asObservable());
    switch (settings.rowDoubleClickAction) {
      case 'DETAILS':
        this.openDetails(torrent);
        break;
      case 'SAVE_PATH':
        if (torrent.content_path) {
          this.commandBus.emit({
            type: 'UI_OPEN_DESTINATION',
            remotePath: torrent.content_path,
            hash: torrent.hash,
          });
        }
        break;
      // Cards cannot be edited in place; renaming is what inline edit offers most.
      case 'INLINE_EDIT':
        this.commandBus.emit({ type: 'UI_RENAME_TORRENT', torrent });
        break;
    }
  }

  private openDetails(torrent: Torrent): void {
    this.commandBus.emit({ type: 'UI_OPEN_TORRENT_DETAILS', hash: torrent.hash });
  }

  /** The lead card if it is still selected and visible, otherwise the last selected one. */
  private leadIndex(items: Torrent[], selected: Set<string>): number {
    if (this.leadHash && selected.has(this.leadHash)) {
      const index = items.findIndex((t) => t.hash === this.leadHash);
      if (index >= 0) return index;
    }
    for (let i = items.length - 1; i >= 0; i--) if (selected.has(items[i].hash)) return i;
    return -1;
  }

  private pageSize(): number {
    const height = this.viewport()?.getViewportSize() ?? 0;
    return Math.max(1, Math.floor(height / this.itemSize));
  }

  /** Scrolls only as far as needed to show the card, like a file list does. */
  private scrollIntoView(hash: string): void {
    const viewport = this.viewport();
    if (!viewport) return;
    const index = this.rowIndex(hash);
    const bottom = this.scrollStrategy.offsetOf(index + 1);
    // The first card of a group comes with its heading.
    const top = this.scrollStrategy.offsetOf(this.rows()[index - 1]?.group ? index - 1 : index);
    const scrollTop = viewport.measureScrollOffset('top');
    const height = viewport.getViewportSize();
    if (top < scrollTop) viewport.scrollToOffset(top);
    else if (bottom > scrollTop + height) viewport.scrollToOffset(bottom - height);
  }

  private rowIndex(hash: string): number {
    return this.rows().findIndex((row) => row.torrent?.hash === hash);
  }

  /** False when there is no visible anchor to start the range from. */
  private selectRange(torrent: Torrent): boolean {
    const items = this.items();
    const from = items.findIndex((t) => t.hash === this.anchorHash);
    const to = items.findIndex((t) => t.hash === torrent.hash);
    if (from < 0 || to < 0) return false;
    this.selectionStore.set(items.slice(Math.min(from, to), Math.max(from, to) + 1));
    return true;
  }

  private toggle(torrent: Torrent): void {
    const current = this.selectionStore.selected();
    if (current.some((t) => t.hash === torrent.hash)) {
      this.selectionStore.set(current.filter((t) => t.hash !== torrent.hash));
    } else {
      this.selectionStore.set([...current, torrent]);
    }
  }

  protected kind(torrent: Torrent): StateKind {
    return stateKind(torrent.state);
  }

  protected variant(torrent: Torrent): string {
    return variantForTorrentState(torrent.state);
  }

  protected percent(torrent: Torrent): string {
    return formatProgressPercent(torrent.progress * 100);
  }

  protected size(torrent: Torrent): string {
    return formatBytes(torrent.size);
  }

  protected speed(value: number): string {
    return formatBytesPerSec(value);
  }

  protected eta(torrent: Torrent): string {
    return etaLabel(torrent);
  }

  protected ratio(torrent: Torrent): string {
    return (torrent.ratio ?? 0).toFixed(2);
  }
}

/** Typing in a field, or using a menu, a list or tabs: those own the arrow keys. */
function isKeyboardOwner(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.isContentEditable ||
    target.closest('[role="menu"], [role="listbox"], [role="tablist"]') !== null
  );
}

/** The card to start from when nothing is selected: the first, or the last going backwards. */
function edgeIndex(code: string, count: number): number | null {
  if (count === 0 || !NAV_KEYS.has(code)) return null;
  return code === 'ArrowUp' || code === 'PageUp' || code === 'End' ? count - 1 : 0;
}

function nextIndex(code: string, lead: number, count: number, page: number): number | null {
  const clamp = (i: number) => Math.max(0, Math.min(i, count - 1));
  switch (code) {
    case 'ArrowDown':
      return clamp(lead + 1);
    case 'ArrowUp':
      return clamp(lead - 1);
    case 'PageDown':
      return clamp(lead + page);
    case 'PageUp':
      return clamp(lead - page);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

const NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']);
