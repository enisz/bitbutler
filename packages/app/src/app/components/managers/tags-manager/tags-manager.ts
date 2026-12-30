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
  faEllipsis,
  faEraser,
  faPlus,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfirmService } from '../../../services/confirm.service';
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

// qBittorrent reports a torrent's tags as one comma-separated string.
const torrentTagNames = (tags: string | undefined): string[] =>
  (tags ?? '').split(',').map((s) => s.trim());

export interface TagRow {
  name: string;
  usageCount: number;
}

/** The current server's tags. */
@Component({
  selector: 'app-tags-manager',
  imports: [ManagerList, BbActionBar, BbBtnContent, BbMenuSheet, FontAwesomeModule, TranslatePipe],
  templateUrl: './tags-manager.html',
  styleUrl: '../manager-row.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TagsManager implements OnInit {
  private readonly qbService = inject(QbService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly confirmService = inject(ConfirmService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly translateService = inject(TranslateService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly toastService = inject(ToastService);
  protected readonly labelColors = inject(LabelColorsService);
  private readonly labelColorMenu = inject(LabelColorMenuService);
  protected readonly isTouch = inject(PlatformService).isTouch;
  protected readonly icons = { faEllipsis, faPlus, faTrashCan };
  protected readonly usageKey = usageKey;

  private readonly tagNames = signal<string[]>([]);
  public readonly selected = signal<TagRow[]>([]);

  public readonly rows = computed<TagRow[]>(() => {
    const torrents = this.torrentStoreService.torrentsArray();
    return this.tagNames().map((name) => ({
      name,
      usageCount: torrents.filter((t) => torrentTagNames(t.tags).includes(name)).length,
    }));
  });

  public readonly trackBy = (tag: TagRow): string => tag.name;
  public readonly matches = (tag: TagRow, text: string): boolean =>
    tag.name.toLowerCase().includes(text.toLowerCase());

  /** The tag whose menu the touch sheet shows. */
  public readonly menuRow = signal<TagRow | null>(null);
  public readonly sheetOpen = signal(false);
  public readonly sheetEntries = computed(() => {
    const tag = this.menuRow();
    return tag ? this.menuEntries([tag]) : [];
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
    if (selected.some((tag) => tag.usageCount > 0)) {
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
    await this.loadTags();
  }

  // Tags have nothing to edit; a tap or double click just selects.
  public onEdit(tag: TagRow): void {
    this.selected.set([tag]);
  }

  public async openNew(): Promise<void> {
    const { TagEditor } = await import('../../../modals/tag-editor/tag-editor');
    const ref = this.modalLauncher.open(TagEditor, { kind: 'dialog' });
    setModalInput(ref, 'existingNames', this.tagNames());
    try {
      await ref.result;
    } catch {
      return; // dismissed - no-op
    }
    await this.loadTags();
  }

  public async deleteSelected(): Promise<void> {
    await this.deleteTags(this.selected());
  }

  public onContextMenu({ items, event }: { items: TagRow[]; event: MouseEvent }): void {
    this.contextMenuService.openAt(event.clientX, event.clientY, {
      items: this.menuEntries(items),
    });
  }

  /** The row's ⋯: a context menu under the button with a mouse, the menu sheet on touch. */
  public openMenu(tag: TagRow, event: MouseEvent): void {
    event.stopPropagation();
    if (this.isTouch()) {
      this.menuRow.set(tag);
      this.sheetOpen.set(true);
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.contextMenuService.openAt(rect.left, rect.bottom, { items: this.menuEntries([tag]) });
  }

  /** The actions for one or more tags, for the context menu and the touch sheet alike. */
  public menuEntries(items: TagRow[]): ContextMenuEntry[] {
    return [
      ...this.labelColorMenu.entries(
        'tag',
        items.map(({ name }) => name),
      ),
      {
        kind: 'item',
        id: 'remove-from-torrents',
        label: 'components.modals.manage-tags.menu.remove-from-torrents',
        icon: faEraser,
        disabled: !items.some((tag) => tag.usageCount > 0),
        action: () => void this.removeFromTorrents(items),
      },
      {
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.deleteTags(items),
        hint: 'Del',
      },
    ];
  }

  private async loadTags(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();
    if (!serverId) return;
    try {
      const tags = await this.qbService.torrents.tags(serverId);
      this.tagNames.set([...tags].sort((a, b) => a.localeCompare(b)));
    } catch (err) {
      console.error(TagsManager.name, 'loadTags', err);
      this.showError('load-failed');
    }
  }

  private async deleteTags(tags: TagRow[]): Promise<void> {
    if (!tags.length) return;
    const count = tags.reduce((sum, t) => sum + t.usageCount, 0);
    const confirmed = await this.confirmService.confirm(
      'components.modals.manage-tags.delete-confirm.title',
      { text: 'components.modals.manage-tags.delete-confirm.message', data: { count } },
      'general.button.delete',
      undefined,
      undefined,
      faTrashCan,
    );
    const serverId = this.serverStoreService.currentServerId();
    if (!confirmed || !serverId) return;

    const names = tags.map((t) => t.name);
    try {
      await this.qbService.torrents.deleteTags(serverId, names);
      this.tagNames.set(this.tagNames().filter((n) => !names.includes(n)));
      this.commandBusService.emit({ type: 'TAG_DELETED', names });
    } catch (err) {
      console.error(TagsManager.name, 'deleteTags', err);
      this.showError('delete-failed');
    }
  }

  private async removeFromTorrents(tags: TagRow[]): Promise<void> {
    const names = tags.map((t) => t.name);
    const hashes = this.torrentStoreService
      .torrentsArray()
      .filter((t) => torrentTagNames(t.tags).some((name) => names.includes(name)))
      .map((t) => t.hash);
    if (!hashes.length) return;

    const confirmed = await this.confirmService.confirm(
      'components.modals.manage-tags.remove-confirm.title',
      {
        text: 'components.modals.manage-tags.remove-confirm.message',
        data: { count: hashes.length },
      },
      'components.modals.manage-tags.remove-confirm.button',
      undefined,
      undefined,
      faEraser,
    );
    const serverId = this.serverStoreService.currentServerId();
    if (!confirmed || !serverId) return;

    try {
      await this.qbService.torrents.removeTags(serverId, hashes, names);
      this.commandBusService.emit({ type: 'TAG_CLEARED', names });
    } catch (err) {
      console.error(TagsManager.name, 'removeFromTorrents', err);
      this.showError('clear-failed');
    }
  }

  private showError(kind: 'load-failed' | 'delete-failed' | 'clear-failed'): void {
    const base = 'components.modals.manage-tags.toast';
    this.toastService.danger(
      this.translateService.instant(`${base}.${kind}`),
      this.translateService.instant(`${base}.${kind}-title`),
    );
  }
}
