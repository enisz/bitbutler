import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { faFileExport, faFileImport } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { AppCommand } from '../../../models/command.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { PlatformService } from '../../../services/platform.service';
import { ServerStoreService } from '../../../services/server-store.service';

/** Saving the torrents and the configuration to a file, and loading them back. */
@Component({
  selector: 'app-backup',
  imports: [BbSectionCard, BbBtnContent, TranslatePipe],
  templateUrl: './backup.html',
  styleUrl: './backup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Backup {
  private readonly commandBusService = inject(CommandBusService);
  private readonly serverStoreService = inject(ServerStoreService);

  protected readonly icons = { faFileExport, faFileImport };
  /** Torrent archives exist only in the desktop app. */
  protected readonly torrentArchive = inject(PlatformService).can('torrentArchive');
  protected readonly serverName = computed(() =>
    this.serverStoreService.signedIn() ? this.serverStoreService.currentServer()?.name : undefined,
  );
  protected readonly serverCount = computed(() => this.serverStoreService.servers().length);

  protected run(command: AppCommand): void {
    this.commandBusService.emit(command);
  }
}
