import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faEllipsis, faPause, faPlay, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbActionBar } from '../../../components/bb-action-bar/bb-action-bar';
import { BbAction, BbActionGroup } from '../../../components/bb-action-bar/bb-action-bar.model';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { CommandBusService } from '../../../services/command-bus.service';
import { PlatformService } from '../../../services/platform.service';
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

type ContextMenuSubmenu = Extract<ContextMenuEntry, { kind: 'submenu' }>;

/** The context menu's submenus that get a button with a menu on a tablet, in this order. */
const TABLET_GROUP_IDS = ['files', 'manage', 'queue', 'transfer', 'maintenance', 'copy'];
/** Only meaningful in the grid's own context menu, or covered by a tap or by Delete. */
const TABLET_LEFT_OUT = new Set([
  'torrent.copyCellValue',
  'row.pin',
  'torrent.details',
  'files.remove',
]);

function toAction(item: ContextMenuItem, run: (item: ContextMenuItem) => void): BbAction {
  return {
    id: item.id,
    labelKey: item.label,
    icon: item.icon,
    disabled: item.disabled,
    titleKey: item.tooltip,
    danger: item.variant === 'danger',
    run: () => run(item),
  };
}

/** A submenu's own entries form one section; a nested submenu becomes a headed section. */
function toGroups(
  submenu: ContextMenuSubmenu,
  run: (item: ContextMenuItem) => void,
): BbActionGroup[] {
  const own: BbAction[] = [];
  const nested: BbActionGroup[] = [];
  for (const child of submenu.children) {
    if ('id' in child && TABLET_LEFT_OUT.has(child.id)) continue;
    if (child.kind === 'item') own.push(toAction(child, run));
    else if (child.kind === 'submenu') {
      const actions = toGroups(child, run).flatMap((group) => group.actions);
      if (actions.length > 0) nested.push({ id: child.id, labelKey: child.label, actions });
    }
  }
  return [...(own.length > 0 ? [{ id: submenu.id, actions: own }] : []), ...nested];
}

/**
 * The tablet's selection bar, wide enough for more than the phone's four buttons: Start, Stop,
 * force resume, one button with a menu per context menu submenu, then Delete.
 */
export function toTabletActions(
  menu: ContextMenuEntry[],
  run: (item: ContextMenuItem) => void,
  base: { start: BbAction; stop: BbAction; delete: BbAction },
): BbAction[] {
  const forceResume = menu.find(
    (entry): entry is ContextMenuItem =>
      entry.kind === 'item' && entry.id === 'control.forceResume',
  );
  const groups = TABLET_GROUP_IDS.flatMap((id) => {
    const submenu = menu.find(
      (entry): entry is ContextMenuSubmenu => entry.kind === 'submenu' && entry.id === id,
    );
    if (!submenu) return [];
    const sections = toGroups(submenu, run);
    return sections.length > 0
      ? [{ id, labelKey: submenu.label, icon: submenu.icon, groups: sections }]
      : [];
  });
  return [
    base.start,
    base.stop,
    ...(forceResume ? [toAction(forceResume, run)] : []),
    ...groups,
    base.delete,
  ];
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

  private readonly isPhone = inject(PlatformService).isPhone;

  protected readonly entries = signal<ContextMenuEntry[]>([]);
  protected readonly moreOpen = signal(false);
  /** The context menu for the current selection, behind the tablet's group buttons. */
  private readonly menu = signal<ContextMenuEntry[]>([]);

  private readonly start: BbAction = {
    id: 'start',
    labelKey: 'pages.main.selection.start',
    icon: faPlay,
    run: () => this.commandBus.emit({ type: 'TORRENT_RESUME' }),
  };
  private readonly stop: BbAction = {
    id: 'stop',
    labelKey: 'pages.main.selection.stop',
    icon: faPause,
    run: () => this.commandBus.emit({ type: 'TORRENT_PAUSE' }),
  };
  private readonly delete: BbAction = {
    id: 'delete',
    labelKey: 'general.button.delete',
    icon: faTrashCan,
    danger: true,
    run: () => this.commandBus.emit({ type: 'UI_TORRENT_DELETE_REQUEST' }),
  };

  protected readonly actions = computed<BbAction[]>(() =>
    this.isPhone()
      ? [
          this.start,
          this.stop,
          this.delete,
          {
            id: 'more',
            labelKey: 'general.button.more',
            icon: faEllipsis,
            run: () => void this.openMore(),
          },
        ]
      : toTabletActions(this.menu(), (entry) => this.run(entry), {
          start: this.start,
          stop: this.stop,
          delete: this.delete,
        }),
  );

  constructor() {
    // The tablet's menus follow the selection: what is enabled depends on the selected torrents.
    let latest = 0;
    effect(() => {
      const selected = this.selectionStore.selected();
      if (this.isPhone() || selected.length === 0) return;
      const request = ++latest;
      void this.torrentMenu
        .buildTorrentMenu({ row: selected[0], selected, rowPinned: null })
        .then((menu) => {
          if (request === latest) this.menu.set(menu);
        });
    });
  }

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
