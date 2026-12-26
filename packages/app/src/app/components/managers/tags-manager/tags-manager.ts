import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { faEraser, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbTooltip } from '../../../directives/bb-tooltip';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { setModalInput } from '../../../utils/modal-input';
import { BbActionBar } from '../../bb-action-bar/bb-action-bar';
import { BbAction } from '../../bb-action-bar/bb-action-bar.model';
import { ManagerList } from '../manager-list/manager-list';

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
  imports: [ManagerList, BbActionBar, BbTooltip, TranslatePipe],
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
  private readonly isTouch = inject(PlatformService).isTouch;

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

  public readonly actions = computed<BbAction[]>(() => {
    const selected = this.selected();
    const actions: BbAction[] = [
      {
        id: 'new',
        labelKey: 'general.button.new',
        icon: faPlus,
        run: () => void this.openNew(),
      },
    ];
    // Touch has no context menu here, so this is offered in the bar.
    if (this.isTouch() && selected.some((tag) => tag.usageCount > 0)) {
      actions.push({
        id: 'remove-from-torrents',
        labelKey: 'general.button.clear',
        icon: faEraser,
        run: () => void this.removeFromTorrents(this.selected()),
      });
    }
    actions.push({
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      disabled: selected.length === 0,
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
    const entries: ContextMenuEntry[] = [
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
    this.contextMenuService.openAt(event.clientX, event.clientY, { items: entries });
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
