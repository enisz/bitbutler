import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { ServerRecord } from '@bitbutler/shared';
import {
  faCheck,
  faFileImport,
  faPenToSquare,
  faPlug,
  faPlus,
  faStar,
  faTrashCan,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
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
import { BbAction } from '../../bb-action-bar/bb-action-bar.model';
import { BbSpinner } from '../../bb-spinner/bb-spinner';
import { ManagerList } from '../manager-list/manager-list';

/** The saved servers with everything that can be done to them. Used in settings and on login. */
@Component({
  selector: 'app-servers-manager',
  imports: [ManagerList, BbActionBar, BbSpinner, TranslatePipe],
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
  private readonly isPhone = this.platform.isPhone;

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

  public readonly actions = computed<BbAction[]>(() => {
    const selected = this.selected();
    const single = selected.length === 1 ? selected[0] : null;
    const usable = selected.filter((server) => !this.isActiveServer(server.id));
    const phoneSelecting = this.isPhone() && selected.length > 0;

    const create: BbAction = {
      id: 'new',
      labelKey: 'general.button.new',
      icon: faPlus,
      run: () => void this.openNew(),
    };
    const edit: BbAction = {
      id: 'edit',
      labelKey: 'general.button.edit',
      icon: faPenToSquare,
      disabled: !single || this.isActiveServer(single.id),
      run: () => void this.openEdit(),
    };
    const connect: BbAction = {
      id: 'connect',
      labelKey: 'general.button.connect',
      icon: faPlug,
      disabled: !single || this.isActiveServer(single.id),
      run: () => this.connectSelected(),
    };
    const makeDefault: BbAction = {
      id: 'default',
      labelKey: single?.auto_login
        ? 'components.servers-manager.button.unset-default'
        : 'components.servers-manager.button.set-default',
      icon: faStar,
      disabled: !single,
      run: () => {
        if (single) void this.toggleDefault(single);
      },
    };
    const remove: BbAction = {
      id: 'delete',
      labelKey: 'general.button.delete',
      icon: faTrashCan,
      danger: true,
      disabled: usable.length === 0,
      run: () => void this.deleteSelected(),
    };
    const importServers: BbAction = {
      id: 'import',
      labelKey: 'components.modals.manage-servers.button.import-servers',
      icon: faFileImport,
      run: () => void this.configurationService.pickAndImport(true),
    };

    return [
      ...(phoneSelecting ? [] : [create]),
      ...(this.isPhone() && !phoneSelecting ? [] : [edit]),
      ...((this.isPhone() && !phoneSelecting) || this.hideConnect() ? [] : [connect]),
      // Touch has no context menu here, so the default server is chosen from the bar.
      ...((this.isPhone() || this.platform.isTouch()) && selected.length > 0 && !this.hideConnect()
        ? [makeDefault]
        : []),
      ...(this.isPhone() && !phoneSelecting ? [] : [remove]),
      ...(phoneSelecting ? [] : [importServers]),
    ];
  });

  constructor() {
    // Only the login and the main page load the list otherwise, so settings could show it empty.
    void this.serverStoreService.refresh();
  }

  public url(server: ServerRecord): string {
    return `${server.protocol}://${server.host}:${server.port}`;
  }

  // The server in use must not be edited or deleted out from under its live session.
  public isActiveServer(id: string): boolean {
    return !this.hideConnect() && id === this.serverStoreService.currentServerId();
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

  async openEdit(): Promise<void> {
    const [server] = this.selected();
    if (server) await this.openEditFor(server);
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

  public connectSelected(): void {
    const [server] = this.selected();
    if (server) this.connectServer(server);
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
    const server = items.length === 1 ? items[0] : null;
    const entries: ContextMenuEntry[] = [];

    if (server && !this.hideConnect()) {
      if (!this.isActiveServer(server.id)) {
        entries.push({
          kind: 'item',
          id: 'connect',
          label: 'general.button.connect',
          icon: faPlug,
          action: () => this.connectServer(server),
        });
      }
      entries.push(
        {
          kind: 'item',
          id: 'toggle-default',
          label: server.auto_login
            ? 'components.modals.manage-servers.tooltip.unset-default'
            : 'components.modals.manage-servers.tooltip.set-as-default',
          icon: server.auto_login ? faCheck : undefined,
          action: () => void this.toggleDefault(server),
        },
        { kind: 'divider' },
      );
    }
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
        action: () => void this.deleteSelected(),
        hint: 'Del',
      });
    }

    if (entries.length) {
      this.contextMenuService.openAt(event.clientX, event.clientY, { items: entries });
    }
  }
}
