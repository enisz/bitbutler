import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faGripVertical,
  faRotateLeft,
  faThumbTack,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import type { Column, GridApi } from 'ag-grid-community';
import { BbBtnContent } from '../../../../components/bb-btn-content/bb-btn-content';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { DEFAULT_TORRENT_LIST_GRID_SETTINGS } from '../../../../models/torrent-list-grid.model';
import { Torrent } from '../../../../models/torrent.model';
import { ConfirmService } from '../../../../services/confirm.service';
import { PlatformService } from '../../../../services/platform.service';

interface PanelColumn {
  id: string;
  label: string;
  pinned: boolean;
  /** Always visible. */
  locked: boolean;
}

/** Chooses and orders the columns of the torrent list. The grid saves its columns by itself. */
@Component({
  selector: 'app-column-panel',
  imports: [BbBtnContent, BbTooltip, DragDropModule, FaIconComponent, TranslatePipe],
  templateUrl: './column-panel.html',
  styleUrl: './column-panel.scss',
  host: { '(keydown.escape)': 'closed.emit()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColumnPanel implements OnInit {
  readonly api = input.required<GridApi<Torrent>>();
  readonly closed = output<void>();

  private readonly confirmService = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly searchInput = viewChild.required<ElementRef<HTMLInputElement>>('search');

  protected readonly icons = { faGripVertical, faRotateLeft, faThumbTack, faXmark };

  protected readonly search = signal('');
  private readonly visible = signal<PanelColumn[]>([]);
  private readonly hidden = signal<PanelColumn[]>([]);

  protected readonly visibleCount = computed(() => this.visible().length);
  protected readonly searching = computed(() => this.search().trim() !== '');
  protected readonly shownVisible = computed(() => this.matching(this.visible()));
  protected readonly shownHidden = computed(() => this.matching(this.hidden()));

  constructor() {
    const isTouch = inject(PlatformService).isTouch;
    afterNextRender(() => {
      // On touch this would bring up the keyboard over the list.
      if (!isTouch()) this.searchInput().nativeElement.focus();
    });
  }

  ngOnInit(): void {
    const api = this.api();
    const read = () => this.readColumns();
    read();

    // Loaded again: the names change with the language.
    const events = ['displayedColumnsChanged', 'newColumnsLoaded'] as const;
    events.forEach((event) => api.addEventListener(event, read));
    this.destroyRef.onDestroy(() => {
      if (!api.isDestroyed()) events.forEach((event) => api.removeEventListener(event, read));
    });
  }

  protected toggle(id: string, show: boolean): void {
    const list = show ? this.shownHidden() : this.shownVisible();
    const index = list.findIndex((column) => column.id === id);
    const neighbour = [list[index + 1], list[index - 1]].find((column) => column && !column.locked);

    this.api().setColumnsVisible([id], show);
    this.readColumns();

    // The row moves to the other list, and the focus would be lost with it.
    if (neighbour) this.focusColumn(neighbour.id);
  }

  protected drop({ previousIndex, currentIndex }: CdkDragDrop<unknown>): void {
    if (previousIndex === currentIndex) return;
    const order = this.visible().map((column) => column.id);
    moveItemInArray(order, previousIndex, currentIndex);
    this.applyOrder(order);
  }

  /** Alt with an arrow key: the drag for the keyboard. */
  protected move(event: Event, id: string, offset: -1 | 1): void {
    event.preventDefault();
    const order = this.visible().map((column) => column.id);
    const from = order.indexOf(id);
    const to = from + offset;
    if (this.searching() || to < 0 || to >= order.length) return;

    moveItemInArray(order, from, to);
    this.applyOrder(order);
    this.focusColumn(id);
  }

  protected async restore(): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      'pages.main.grid.column-panel.restore-title',
      'pages.main.grid.column-panel.restore-message',
      'pages.main.grid.column-panel.restore',
    );
    if (!confirmed || this.api().isDestroyed()) return;

    this.api().applyColumnState({ defaultState: { pinned: null } });
    this.applyOrder(DEFAULT_TORRENT_LIST_GRID_SETTINGS.columnState as string[]);
  }

  /** Shows these columns in this order and hides the others. */
  private applyOrder(ids: string[]): void {
    const others = this.api()
      .getColumnState()
      .map((column) => column.colId)
      .filter((id) => !ids.includes(id));
    this.api().applyColumnState({
      state: [
        ...ids.map((colId) => ({ colId, hide: false })),
        ...others.map((colId) => ({ colId, hide: true })),
      ],
      applyOrder: true,
    });
    this.readColumns();
  }

  private focusColumn(id: string): void {
    afterNextRender(
      () =>
        Array.from(this.elementRef.nativeElement.querySelectorAll<HTMLInputElement>('[data-id]'))
          .find((box) => box.dataset['id'] === id)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  private readColumns(): void {
    // The grid delivers its events later, some of them after it is gone.
    if (this.api().isDestroyed()) return;

    const toItem = (column: Column): PanelColumn => ({
      id: column.getColId(),
      label: column.getColDef().headerName ?? column.getColId(),
      pinned: column.isPinned(),
      locked: !!column.getColDef().lockVisible,
    });
    // In the order of the screen, where the pinned ones are at the edges.
    this.visible.set(this.api().getAllDisplayedColumns().map(toItem));
    this.hidden.set(
      (this.api().getColumns() ?? [])
        .filter((column) => !column.isVisible())
        .map(toItem)
        .sort((a, b) => a.label.localeCompare(b.label)),
    );
  }

  private matching(columns: PanelColumn[]): PanelColumn[] {
    const query = this.search().trim().toLowerCase();
    return query ? columns.filter((c) => c.label.toLowerCase().includes(query)) : columns;
  }
}
