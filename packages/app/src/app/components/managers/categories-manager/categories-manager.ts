import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCircleInfo,
  faEllipsis,
  faEraser,
  faPenToSquare,
  faPlus,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import type { Torrent } from '../../../models/torrent.model';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfirmCallout, ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { LabelColorMenuService } from '../../../services/label-color-menu.service';
import { LabelColorsService } from '../../../services/label-colors.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { setModalInput } from '../../../utils/modal-input';
import { BbActionBar } from '../../bb-action-bar/bb-action-bar';
import { BbAction } from '../../bb-action-bar/bb-action-bar.model';
import { BbBtnContent } from '../../bb-btn-content/bb-btn-content';
import { BbMenuSheet } from '../../bb-menu-sheet/bb-menu-sheet';
import { ManagerList } from '../manager-list/manager-list';
import { usageKey } from '../usage';

export interface CategoryEntry {
  name: string;
  savePath: string;
}

export interface CategoryRow extends CategoryEntry {
  usageCount: number;
}

/** The current server's categories. */
@Component({
  selector: 'app-categories-manager',
  imports: [ManagerList, BbActionBar, BbBtnContent, BbMenuSheet, FontAwesomeModule, TranslatePipe],
  templateUrl: './categories-manager.html',
  styleUrl: '../manager-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesManager implements OnInit {
  private readonly qbService = inject(QbService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly confirmService = inject(ConfirmService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly translateService = inject(TranslateService);
  private readonly toastService = inject(ToastService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly contextMenuService = inject(ContextMenuService);
  protected readonly labelColors = inject(LabelColorsService);
  private readonly labelColorMenu = inject(LabelColorMenuService);
  protected readonly isTouch = inject(PlatformService).isTouch;
  protected readonly icons = { faEllipsis, faPlus, faTrashCan };
  protected readonly usageKey = usageKey;

  private readonly categories = signal<CategoryEntry[]>([]);
  public readonly selected = signal<CategoryRow[]>([]);

  public readonly rows = computed<CategoryRow[]>(() => {
    const torrents = this.torrentStoreService.torrentsArray();
    return this.categories().map((c) => ({
      ...c,
      usageCount: torrents.filter((t) => t.category === c.name).length,
    }));
  });

  public readonly trackBy = (category: CategoryRow): string => category.name;
  public readonly matches = (category: CategoryRow, text: string): boolean =>
    `${category.name} ${category.savePath}`.toLowerCase().includes(text.toLowerCase());

  /** The category whose menu the touch sheet shows. */
  public readonly menuRow = signal<CategoryRow | null>(null);
  public readonly sheetOpen = signal(false);
  public readonly sheetEntries = computed(() => {
    const category = this.menuRow();
    return category ? this.menuEntries([category]) : [];
  });

  /** A touch selection's bar, at the bottom like the torrent list's. */
  public readonly selectionActions = computed<BbAction[]>(() => {
    const selected = this.selected();
    const actions: BbAction[] = [
      {
        id: 'cancel',
        labelKey: 'general.button.cancel',
        icon: faXmark,
        run: () => this.selected.set([]),
      },
    ];
    if (selected.some((category) => category.usageCount > 0)) {
      actions.push({
        id: 'remove-from-torrents',
        labelKey: 'components.manager-list.remove',
        icon: faEraser,
        run: () => void this.removeFromTorrents(this.selected()),
      });
    }
    actions.push({
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      run: () => void this.deleteSelected(),
    });
    return actions;
  });

  public async ngOnInit(): Promise<void> {
    await this.reloadCategories();
  }

  public async openNew(): Promise<void> {
    const { CategoryEditor } = await import('../../../modals/category-editor/category-editor');
    const ref = this.modalLauncher.open(CategoryEditor, { kind: 'dialog' });
    setModalInput(
      ref,
      'existingNames',
      this.categories().map((c) => c.name),
    );
    try {
      await ref.result;
    } catch {
      return; // dismissed - no-op
    }
    await this.reloadCategories();
  }

  public async openEdit(category: CategoryEntry): Promise<void> {
    const { CategoryEditor } = await import('../../../modals/category-editor/category-editor');
    const ref = this.modalLauncher.open(CategoryEditor, { kind: 'dialog' });
    setModalInput(ref, 'category', { name: category.name, savePath: category.savePath });
    try {
      await ref.result;
    } catch {
      return; // dismissed - no-op
    }
    await this.reloadCategories();
  }

  public async deleteSelected(): Promise<void> {
    await this.deleteCategories(this.selected());
  }

  public onContextMenu({ items, event }: { items: CategoryRow[]; event: MouseEvent }): void {
    this.contextMenuService.openAt(event.clientX, event.clientY, {
      items: this.menuEntries(items),
    });
  }

  /** The row's ⋯: a context menu under the button with a mouse, the menu sheet on touch. */
  public openMenu(category: CategoryRow, event: MouseEvent): void {
    event.stopPropagation();
    if (this.isTouch()) {
      this.menuRow.set(category);
      this.sheetOpen.set(true);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.contextMenuService.openAt(rect.left, rect.bottom, {
      items: this.menuEntries([category]),
    });
  }

  /** The actions for one or more categories, for the context menu and the touch sheet alike. */
  public menuEntries(items: CategoryRow[]): ContextMenuEntry[] {
    const entries = this.labelColorMenu.entries(
      'category',
      items.map(({ name }) => name),
    );
    if (items.length === 1) {
      entries.push({
        kind: 'item',
        id: 'edit',
        label: 'general.button.edit',
        icon: faPenToSquare,
        action: () => void this.openEdit(items[0]),
      });
    }
    entries.push(
      {
        kind: 'item',
        id: 'remove-from-torrents',
        label: 'components.modals.manage-categories.menu.remove-from-torrents',
        icon: faEraser,
        disabled: !items.some((c) => c.usageCount > 0),
        action: () => void this.removeFromTorrents(items),
      },
      {
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.deleteCategories(items),
        hint: 'Del',
      },
    );
    return entries;
  }

  private torrentsIn(categories: CategoryRow[]): Torrent[] {
    const names = categories.map((c) => c.name);
    return this.torrentStoreService.torrentsArray().filter((t) => names.includes(t.category));
  }

  // With Automatic Torrent Management on, a torrent follows its category's save path, so taking
  // the category away (or deleting it) moves the files. Without it nothing moves, so no note.
  private autoTmmCallout(torrents: Torrent[]): ConfirmCallout | undefined {
    const count = torrents.filter((t) => t.auto_tmm).length;
    if (!count) return undefined;
    return {
      variant: 'info',
      icon: faCircleInfo,
      title: this.translateService.instant('components.modals.manage-categories.auto-tmm.title'),
      message: this.translateService.instant(
        'components.modals.manage-categories.auto-tmm.message',
        {
          count,
        },
      ),
    };
  }

  private async removeFromTorrents(categories: CategoryRow[]): Promise<void> {
    const torrents = this.torrentsIn(categories);
    if (!torrents.length) return;

    const confirmed = await this.confirmService.confirm(
      'components.modals.manage-categories.remove-confirm.title',
      {
        text: 'components.modals.manage-categories.remove-confirm.message',
        data: { count: torrents.length },
      },
      'components.modals.manage-categories.remove-confirm.button',
      undefined,
      undefined,
      faEraser,
      this.autoTmmCallout(torrents),
    );
    if (!confirmed) return;

    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;

    try {
      await this.qbService.torrents.clearCategory(
        serverId,
        torrents.map((t) => t.hash),
      );
      this.commandBusService.emit({
        type: 'CATEGORY_CLEARED',
        names: categories.map((c) => c.name),
      });
    } catch (err) {
      console.error(CategoriesManager.name, 'removeFromTorrents', err);
      this.toastService.danger(
        this.translateService.instant('components.modals.manage-categories.toast.clear-failed'),
        this.translateService.instant(
          'components.modals.manage-categories.toast.clear-failed-title',
        ),
      );
    }
  }

  private async deleteCategories(categories: CategoryRow[]): Promise<void> {
    if (!categories.length) return;
    const count = categories.reduce((sum, c) => sum + c.usageCount, 0);
    const confirmed = await this.confirmService.confirm(
      'components.modals.manage-categories.delete-confirm.title',
      { text: 'components.modals.manage-categories.delete-confirm.message', data: { count } },
      'general.button.delete',
      undefined,
      undefined,
      faTrashCan,
      this.autoTmmCallout(this.torrentsIn(categories)),
    );
    if (!confirmed) return;

    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;

    const names = categories.map((c) => c.name);
    try {
      await this.qbService.torrents.removeCategories(serverId, names);
      this.categories.set(this.categories().filter((c) => !names.includes(c.name)));
      this.commandBusService.emit({ type: 'CATEGORY_DELETED', names });
    } catch (err) {
      console.error(CategoriesManager.name, 'deleteCategories', err);
      this.toastService.danger(
        this.translateService.instant('components.modals.manage-categories.toast.delete-failed'),
        this.translateService.instant(
          'components.modals.manage-categories.toast.delete-failed-title',
        ),
      );
    }
  }

  private async reloadCategories(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;
    try {
      const raw = await this.qbService.torrents.categories(serverId);
      this.categories.set(
        Object.values(raw)
          .map((c) => ({ name: c.name, savePath: c.savePath ?? '' }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    } catch (err) {
      console.error(CategoriesManager.name, 'reloadCategories', err);
      this.toastService.danger(
        this.translateService.instant('components.modals.manage-categories.toast.load-failed'),
        this.translateService.instant(
          'components.modals.manage-categories.toast.load-failed-title',
        ),
      );
    }
  }
}
