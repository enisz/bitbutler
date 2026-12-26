import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { ServerRecord } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCheck,
  faEllipsis,
  faFileImport,
  faPenToSquare,
  faPlug,
  faPlus,
  faStar,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbTooltip } from '../../../directives/bb-tooltip';
import type { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfigurationService } from '../../../services/configuration.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ServerService } from '../../../services/server.service';
import { ToastService } from '../../../services/toast.service';
import { setModalInput } from '../../../utils/modal-input';
import { BbActionBar } from '../../bb-action-bar/bb-action-bar';
import type { BbAction } from '../../bb-action-bar/bb-action-bar.model';
import { BbBtnContent } from '../../bb-btn-content/bb-btn-content';
import { BbMenuSheet } from '../../bb-menu-sheet/bb-menu-sheet';
import { BbSpinner } from '../../bb-spinner/bb-spinner';
import { ManagerList } from '../manager-list/manager-list';

/** The saved servers with everything that can be done to them. Used in settings and on login. */
@Component({
  selector: 'app-servers-manager',
  imports: [
    ManagerList,
    BbActionBar,
    BbMenuSheet,
    BbTooltip,
    BbSpinner,
    BbBtnContent,
    FontAwesomeModule,
    TranslatePipe,
  ],
  templateUrl: './servers-manager.html',
  styleUrl: './servers-manager.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServersManager {
  /** On the login page: there is no live session, so nothing is "in use" or connectable. */
  public readonly hideConnect = input(false);

  private readonly serverStoreService = inject(ServerStoreService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly confirmService = inject(ConfirmService);
  private readonly serverService = inject(ServerService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly platform = inject(PlatformService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public readonly loading = this.serverStoreService.loading;
  public readonly selected = signal<ServerRecord[]>([]);

  public readonly sorted = computed(() =>
    [...this.serverStoreService.servers()].sort((a, b) =>
      (a.name || a.host).localeCompare(b.name || b.host),
    ),
  );

  public readonly trackBy = (server: ServerRecord): string => server.id;

  public readonly matches = (server: ServerRecord, text: string): boolean =>
    [server.name, this.url(server), server.username]
      .join(' ')
      .toLowerCase()
      .includes(text.toLowerCase());

  /** The server whose menu the touch sheet shows. */
  public readonly menuServer = signal<ServerRecord | null>(null);
  public readonly sheetOpen = signal(false);
  /** The selected servers that can be deleted: the server in use cannot. */
  public readonly deletable = computed(() =>
    this.selected().filter((server) => !this.isActiveServer(server.id)),
  );
  /** A touch selection's bar, at the bottom like the torrent list's. */
  public readonly selectionActions = computed<BbAction[]>(() => [
    {
      id: 'cancel',
      labelKey: 'general.button.cancel',
      icon: faXmark,
      run: () => this.clearSelection(),
    },
    {
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      disabled: this.deletable().length === 0,
      run: () => void this.deleteSelected(),
    },
  ]);
  public readonly sheetEntries = computed(() => {
    const server = this.menuServer();
    return server ? this.menuEntries([server]) : [];
  });
  protected readonly isTouch = this.platform.isTouch;
  protected readonly icons = {
    faEllipsis,
    faFileImport,
    faPlug,
    faPlus,
    faStar,
    faTrashCan,
    faXmark,
  };

  constructor() {
    // Only the login and the main page load the list otherwise, so settings could show it empty.
    void this.serverStoreService.refresh();
  }

  public url(server: ServerRecord): string {
    return `${server.protocol}://${server.host}:${server.port}`;
  }

  // The server in use must not be edited or deleted out from under its live session.
  public isActiveServer(id: string): boolean {
    return this.hasSession() && id === this.serverStoreService.currentServerId();
  }

  /** Signing in happens on the login page, so without a session nothing is in use or connectable. */
  protected hasSession(): boolean {
    return !this.hideConnect() && this.serverStoreService.signedIn();
  }

  async openNew(): Promise<void> {
    const { ServerEditor } = await import('../../../modals/server-editor/server-editor');
    const ref = this.modalLauncher.open(ServerEditor, { kind: 'form' });
    try {
      const id: string = await ref.result;
      this.commandBusService.emit({ type: 'SERVER_ADDED', id });
    } catch {
      // dismissed - no-op
    }
  }

  public onEdit(server: ServerRecord): void {
    if (!this.isActiveServer(server.id)) {
      void this.openEditFor(server);
      return;
    }
    // A tap on touch would otherwise do nothing at all.
    this.toastService.info(
      this.translateService.instant('components.servers-manager.in-use.message'),
      this.translateService.instant('components.servers-manager.in-use.title'),
    );
  }

  private async openEditFor(server: ServerRecord): Promise<void> {
    const { ServerEditor } = await import('../../../modals/server-editor/server-editor');
    const ref = this.modalLauncher.open(ServerEditor, { kind: 'form' });
    setModalInput(ref, 'id', server.id);
    await ref.result.catch(() => {});
  }

  async toggleDefault(server: ServerRecord): Promise<void> {
    await this.serverService.update(server.id, { auto_login: !server.auto_login });
    this.commandBusService.emit({ type: 'SERVER_UPDATED', id: server.id });
  }

  // The switch command logs in, asking for credentials when the server needs them.
  private connectServer(server: ServerRecord): void {
    this.commandBusService.emit({ type: 'UI_SERVER_SWITCH', id: server.id });
  }

  async deleteSelected(): Promise<void> {
    const servers = this.selected().filter((server) => !this.isActiveServer(server.id));
    if (servers.length) await this.deleteServers(servers);
  }

  private async deleteServers(servers: ServerRecord[]): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      'components.modals.manage-servers.delete-confirm.title',
      servers.length === 1
        ? {
            text: 'components.modals.manage-servers.delete-confirm.message',
            data: { name: servers[0].name || servers[0].host },
          }
        : {
            text: 'components.modals.manage-servers.delete-confirm.message-plural',
            data: { count: servers.length },
          },
      'general.button.delete',
      undefined,
      undefined,
      faTrashCan,
    );
    if (!confirmed) return;

    this.commandBusService.emit({ type: 'SERVER_DELETED', ids: servers.map((s) => s.id) });
  }

  public onContextMenu({ items, event }: { items: ServerRecord[]; event: MouseEvent }): void {
    const entries = this.menuEntries(items);
    if (entries.length) {
      this.contextMenuService.openAt(event.clientX, event.clientY, { items: entries });
    }
  }

  /** The card's ⋯: a context menu under the button with a mouse, the menu sheet on touch. */
  public openMenu(server: ServerRecord, event: MouseEvent): void {
    event.stopPropagation();
    if (this.isTouch()) {
      this.menuServer.set(server);
      this.sheetOpen.set(true);
      return;
    }
    const entries = this.menuEntries([server]);
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (entries.length) this.contextMenuService.openAt(rect.left, rect.bottom, { items: entries });
  }

  public connect(server: ServerRecord, event: MouseEvent): void {
    event.stopPropagation();
    // The second click of a double click would start a second switch.
    if (event.detail > 1) return;
    this.connectServer(server);
  }

  public importServers(): void {
    void this.configurationService.pickAndImport(true);
  }

  public clearSelection(): void {
    this.selected.set([]);
  }

  /** The actions for one or more servers, for the context menu and the touch sheet alike. */
  public menuEntries(items: ServerRecord[]): ContextMenuEntry[] {
    const server = items.length === 1 ? items[0] : null;
    const entries: ContextMenuEntry[] = [];

    if (server && !this.hideConnect()) {
      if (this.hasSession() && !this.isActiveServer(server.id)) {
        entries.push({
          kind: 'item',
          id: 'connect',
          label: 'general.button.connect',
          icon: faPlug,
          action: () => this.connectServer(server),
        });
      }
      entries.push({
        kind: 'item',
        id: 'toggle-default',
        label: server.auto_login
          ? 'components.modals.manage-servers.tooltip.unset-default'
          : 'components.modals.manage-servers.tooltip.set-as-default',
        icon: server.auto_login ? faCheck : faStar,
        action: () => void this.toggleDefault(server),
      });
    }
    const defaultEnd = entries.length;
    if (server && !this.isActiveServer(server.id)) {
      entries.push({
        kind: 'item',
        id: 'edit',
        label: 'general.button.edit',
        icon: faPenToSquare,
        action: () => void this.openEditFor(server),
      });
    }
    if (items.some((item) => !this.isActiveServer(item.id))) {
      entries.push({
        kind: 'item',
        id: 'delete',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        action: () =>
          void this.deleteServers(items.filter((item) => !this.isActiveServer(item.id))),
        hint: 'Del',
      });
    }
    // The divider only separates the default toggle from Edit / Delete when either follows it.
    if (defaultEnd > 0 && entries.length > defaultEnd)
      entries.splice(defaultEnd, 0, { kind: 'divider' });
    return entries;
  }
}
