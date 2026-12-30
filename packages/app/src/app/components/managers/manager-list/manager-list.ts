import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  contentChild,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faGripVertical } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { LongPressDirective } from '../../../directives/long-press';
import { PlatformService } from '../../../services/platform.service';
import { isNarrow, observeWidth } from '../../../utils/observe-width';

const NARROW_BELOW = 600;

/**
 * The list of the servers, tags and categories managers: a search field (with room for tools
 * next to it) over a list or a grid of cards, either as tall as its items. With a mouse it selects like the torrent cards (click, Ctrl, Shift, double click, right
 * click); on touch a tap edits and a long press starts selecting.
 */
@Component({
  selector: 'app-bb-manager-list',
  imports: [DragDropModule, FontAwesomeModule, NgTemplateOutlet, TranslatePipe, LongPressDirective],
  templateUrl: './manager-list.html',
  styleUrl: './manager-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagerList<T> {
  public readonly items = input.required<T[]>();
  public readonly trackBy = input.required<(item: T) => string>();
  public readonly filterFn = input.required<(item: T, text: string) => boolean>();
  public readonly filterText = model('');
  public readonly selected = model<T[]>([]);

  public readonly edit = output<T>();
  public readonly contextMenu = output<{ items: T[]; event: MouseEvent }>();
  public readonly deleteKey = output<void>();

  /** The rows of the `list` layout get a grip to drag them by. */
  public readonly reorderable = input(false);
  public readonly reorder = output<{ item: T; to: number }>();
  protected readonly gripIcon = faGripVertical;

  /** `list`: rows in one frame; `cards`: a grid of cards. Both take the height they need. */
  public readonly layout = input<'list' | 'cards'>('list');

  /**
   * Context: the item as `$implicit`, `narrow` for a two-line layout, `selecting` in touch selection
   * mode. Only a direct child counts: a control flow block inside the projected tools is a template
   * too.
   */
  public readonly row = contentChild(TemplateRef, { descendants: false });

  private readonly isTouch = inject(PlatformService).isTouch;
  private readonly width = observeWidth(inject(ElementRef));
  protected readonly narrow = isNarrow(this.width, NARROW_BELOW);

  /** Touch selection mode: a tap toggles, so the row's own buttons step aside. */
  public readonly selecting = computed(() => this.isTouch() && this.selected().length > 0);

  public readonly visible = computed(() => {
    const text = this.filterText().trim();
    return text ? this.items().filter((item) => this.filterFn()(item, text)) : this.items();
  });

  /** Not in a searched list, whose places are not those of the whole one. */
  protected readonly canReorder = computed(
    () => this.reorderable() && !this.selecting() && this.visible().length === this.items().length,
  );

  private readonly selectedKeys = computed(
    () => new Set(this.selected().map((item) => this.trackBy()(item))),
  );

  /** Where a Shift+click range starts. */
  private anchor: string | null = null;

  protected readonly key = (_index: number, item: T): string => this.trackBy()(item);

  constructor() {
    // Items that are gone must not stay selected, and the selection follows the newest objects.
    effect(() => {
      const items = this.items();
      untracked(() => {
        const selected = this.selected();
        if (!selected.length) return;
        const byKey = new Map(items.map((item) => [this.trackBy()(item), item]));
        this.selected.set(
          selected
            .map((item) => byKey.get(this.trackBy()(item)))
            .filter((item): item is T => item !== undefined),
        );
      });
    });
  }

  public isSelected(item: T): boolean {
    return this.selectedKeys().has(this.trackBy()(item));
  }

  public onClick(item: T, event: MouseEvent): void {
    if (this.isTouch()) {
      if (this.selected().length) this.toggle(item);
      else this.edit.emit(item);
      return;
    }
    if (event.shiftKey && this.selectRange(item)) return;
    if (event.ctrlKey || event.metaKey) this.toggle(item);
    else this.selected.set([item]);
    this.anchor = this.trackBy()(item);
  }

  public onDoubleClick(item: T): void {
    if (!this.isTouch()) this.edit.emit(item);
  }

  public onLongPress(item: T): void {
    if (this.selected().length) this.toggle(item);
    else this.selected.set([item]);
  }

  public onContextMenu(item: T, event: MouseEvent): void {
    event.preventDefault();
    // Touch devices raise this on a long press, which already starts selecting.
    if (this.isTouch()) return;
    if (!this.isSelected(item)) {
      this.selected.set([item]);
      this.anchor = this.trackBy()(item);
    }
    this.contextMenu.emit({ items: this.selected(), event });
  }

  protected onDrop(event: CdkDragDrop<unknown>): void {
    if (event.previousIndex === event.currentIndex) return;
    this.reorder.emit({ item: this.items()[event.previousIndex], to: event.currentIndex });
  }

  protected isTouchDevice(): boolean {
    return this.isTouch();
  }

  /** False when there is no visible anchor to start the range from. */
  private selectRange(item: T): boolean {
    const keys = this.visible().map((i) => this.trackBy()(i));
    const from = this.anchor === null ? -1 : keys.indexOf(this.anchor);
    const to = keys.indexOf(this.trackBy()(item));
    if (from < 0 || to < 0) return false;
    this.selected.set(this.visible().slice(Math.min(from, to), Math.max(from, to) + 1));
    return true;
  }

  private toggle(item: T): void {
    const key = this.trackBy()(item);
    this.selected.set(
      this.isSelected(item)
        ? this.selected().filter((i) => this.trackBy()(i) !== key)
        : [...this.selected(), item],
    );
  }
}
