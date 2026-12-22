import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faEllipsis, faPause, faPlay, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbActionBar } from '../../../components/bb-action-bar/bb-action-bar';
import { BbAction } from '../../../components/bb-action-bar/bb-action-bar.model';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { CommandBusService } from '../../../services/command-bus.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { buildMoreEntries } from '../cards/card-more.utils';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../grid/context-menu/grid-context-menu.service';

type ContextMenuItem = Extract<ContextMenuEntry, { kind: 'item' }>;

/** Submenus become headed sections: the sheet has one level. */
function flatten(entries: ContextMenuEntry[]): ContextMenuEntry[] {
  return entries.flatMap((entry) =>
    entry.kind === 'submenu'
      ? [{ kind: 'header', label: entry.label } as const, ...flatten(entry.children)]
      : [entry],
  );
}

/** The bar at the bottom while torrents are being selected by touch. */
@Component({
  selector: 'app-selection-action-bar',
  imports: [BbActionBar, BbBottomSheet, FontAwesomeModule, TranslatePipe],
  templateUrl: './selection-action-bar.html',
  styleUrl: './selection-action-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectionActionBar {
  private readonly commandBus = inject(CommandBusService);
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly torrentMenu = inject(GridContextMenuService);

  protected readonly entries = signal<ContextMenuEntry[]>([]);
  protected readonly moreOpen = signal(false);

  protected readonly actions: BbAction[] = [
    {
      id: 'start',
      labelKey: 'pages.main.selection.start',
      icon: faPlay,
      run: () => this.commandBus.emit({ type: 'TORRENT_RESUME' }),
    },
    {
      id: 'stop',
      labelKey: 'pages.main.selection.stop',
      icon: faPause,
      run: () => this.commandBus.emit({ type: 'TORRENT_PAUSE' }),
    },
    {
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      run: () => this.commandBus.emit({ type: 'UI_TORRENT_DELETE_REQUEST' }),
    },
    {
      id: 'more',
      labelKey: 'general.button.more',
      icon: faEllipsis,
      run: () => void this.openMore(),
    },
  ];

  protected run(entry: ContextMenuItem): void {
    this.moreOpen.set(false);
    if (typeof entry.action === 'function') entry.action();
    else if (entry.action) this.commandBus.emit(entry.action);
  }

  private async openMore(): Promise<void> {
    const selected = this.selectionStore.selected();
    if (selected.length === 0) return;
    const entries = await this.torrentMenu.buildTorrentMenu({
      row: selected[0],
      selected,
      rowPinned: null,
    });
    this.entries.set(flatten(buildMoreEntries(entries)));
    this.moreOpen.set(true);
  }
}
