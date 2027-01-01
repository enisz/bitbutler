import { Injectable, inject } from '@angular/core';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import { SavedFilter } from '../models/saved-filter.model';
import { escapeHtml } from '../utils/escape-html';
import { setModalInput } from '../utils/modal-input';
import { CommandBusService } from './command-bus.service';
import { ConfirmService } from './confirm.service';
import { ModalLauncherService } from './modal-launcher.service';
import { SavedFiltersService } from './saved-filters.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

/** What the chips above the list and the settings pane do with the saved filters. */
@Injectable({ providedIn: 'root' })
export class SavedFilterActionsService {
  private readonly savedFilters = inject(SavedFiltersService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly commandBus = inject(CommandBusService);
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  /** Saves the current filters under a name. */
  public saveCurrent(): Promise<void> {
    return this.openEditor(null);
  }

  public rename(filter: SavedFilter): Promise<void> {
    return this.openEditor(filter);
  }

  public async remove(filters: readonly SavedFilter[]): Promise<void> {
    if (filters.length === 0) return;
    const serverId = this.serverStore.currentServerId();
    const one = filters.length === 1;
    const confirmed = await this.confirmService.confirm(
      `components.saved-filter.delete.${one ? 'title' : 'title-many'}`,
      {
        text: `components.saved-filter.delete.${one ? 'message' : 'message-many'}`,
        // The dialog shows its message as HTML.
        data: { name: escapeHtml(filters[0].name), count: filters.length },
      },
      'general.button.delete',
      undefined,
      undefined,
      faTrashCan,
    );
    if (!confirmed) return;
    const ids = filters.map((f) => f.id);
    await this.run(this.savedFilters.remove(ids, serverId), 'delete-failed');
  }

  public update(filter: SavedFilter): Promise<void> {
    return this.run(this.savedFilters.update(filter.id), 'save-failed');
  }

  public move(filter: SavedFilter, to: number): Promise<void> {
    return this.run(this.savedFilters.move(filter.id, to), 'save-failed');
  }

  /** Opens the export with the torrents of this filter chosen. */
  public exportTorrents(filter: SavedFilter): void {
    this.commandBus.emit({ type: 'UI_EXPORT_TORRENTS', savedFilterId: filter.id });
  }

  private async openEditor(filter: SavedFilter | null): Promise<void> {
    const { SavedFilterEditor } = await import('../modals/saved-filter-editor/saved-filter-editor');
    const ref = this.modalLauncher.open(SavedFilterEditor, { kind: 'dialog' });
    if (filter) setModalInput(ref, 'filter', filter);
    await ref.result.catch(() => undefined);
  }

  private async run(change: Promise<void>, titleKey: string): Promise<void> {
    try {
      await change;
    } catch (error) {
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant(`components.saved-filter.toast.${titleKey}`),
      );
    }
  }
}
