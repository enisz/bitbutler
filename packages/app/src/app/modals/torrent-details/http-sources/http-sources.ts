import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faCopy, faPen, faPlus, faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { escapeHtml } from '../../../utils/escape-html';
import { setModalInput } from '../../../utils/modal-input';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';

/** The HTTP sources (web seeds) of the torrent. A list everywhere: they have nothing but a URL. */
@Component({
  selector: 'app-http-sources',
  imports: [NgTemplateOutlet, FontAwesomeModule, TranslatePipe, BbBtnContent],
  templateUrl: './http-sources.html',
  styleUrl: './http-sources.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HttpSources implements TorrentDetailTabComponent {
  protected readonly dataService = inject(TorrentDetailsDataService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly confirmService = inject(ConfirmService);
  private readonly contextMenuService = inject(ContextMenuService);
  private readonly gridContextMenuService = inject(GridContextMenuService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly isTouch = inject(PlatformService).isTouch;

  protected readonly icons = { faCopy, faPen, faPlus, faTrashCan };

  protected readonly editable = this.dataService.webSeedsEditable;
  protected readonly status = this.dataService.webSeedsStatus;
  protected readonly sources = computed(() =>
    this.dataService.webSeeds().map(({ url }) => ({ url, host: this.host(url) })),
  );

  /** The host for the card title, or the whole url when it does not parse. */
  private host(url: string): string {
    return (URL.canParse(url) && new URL(url).hostname) || url;
  }

  public copy(url: string): void {
    this.gridContextMenuService.copyToClipboard(
      url,
      this.translateService.instant('components.modals.torrent-details.http-sources.address'),
    );
  }

  /** Opens the editor for one source, or for new ones. */
  public async openEditor(url: string | null = null): Promise<void> {
    const { HttpSourcesEditor } = await import('../../http-sources-editor/http-sources-editor');
    const ref = this.modalLauncher.open(HttpSourcesEditor, { kind: 'dialog' });
    setModalInput(ref, 'hash', this.dataService.hash());
    setModalInput(ref, 'url', url);
    try {
      await ref.result;
    } catch {
      return; // dismissed
    }
    this.dataService.webSeedsChanged();
  }

  public async remove(url: string): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      'components.modals.torrent-details.http-sources.remove-confirm.title',
      {
        text: 'components.modals.torrent-details.http-sources.remove-confirm.message',
        // The dialog shows its message as HTML, and an address is full of `&`.
        data: { url: escapeHtml(url) },
      },
      'components.modals.torrent-details.http-sources.remove',
      undefined,
      undefined,
      faTrashCan,
    );
    const serverId = this.serverStoreService.currentServerId();
    if (!confirmed || !serverId) return;

    try {
      await this.qbService.torrents.removeWebSeeds(serverId, this.dataService.hash(), [url], {
        suppressErrors: true,
      });
    } catch (err) {
      console.error(HttpSources.name, 'remove', err);
      this.toastService.danger(
        // The toast shows HTML, and the server repeats the address in its message.
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant(
          'components.modals.torrent-details.http-sources.toast.remove-failed-title',
        ),
      );
    }
    this.dataService.webSeedsChanged();
  }

  /** Only with a mouse: a long press on a phone selects the text, and the buttons do the same. */
  protected openMenu(url: string, event: MouseEvent): void {
    if (this.isTouch()) return;
    event.preventDefault();
    this.contextMenuService.openAt(event.clientX, event.clientY, { items: this.menu(url) });
  }

  private menu(url: string): ContextMenuEntry[] {
    const copy: ContextMenuEntry = {
      kind: 'item',
      id: 'http-source.copy',
      label: 'components.modals.torrent-details.http-sources.copy',
      icon: faCopy,
      action: () => this.copy(url),
    };
    if (!this.editable()) return [copy];
    return [
      copy,
      {
        kind: 'item',
        id: 'http-source.edit',
        label: 'general.button.edit',
        icon: faPen,
        action: () => void this.openEditor(url),
      },
      { kind: 'divider' },
      {
        kind: 'item',
        id: 'http-source.remove',
        label: 'components.modals.torrent-details.http-sources.remove',
        icon: faTrashCan,
        variant: 'danger',
        action: () => void this.remove(url),
      },
    ];
  }
}
