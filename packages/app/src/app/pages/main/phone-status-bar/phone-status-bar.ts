import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faChevronUp, faDownload, faHdd, faUpload } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { formatBytes, formatBytesPerSec } from '../../../pipes/format-bytes';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { TransferSheet } from '../transfer-sheet/transfer-sheet';

/** The phone footer: live speeds and free space. Tapping it opens the transfer sheet. */
@Component({
  selector: 'app-phone-status-bar',
  imports: [FontAwesomeModule, TranslatePipe, TransferSheet],
  templateUrl: './phone-status-bar.html',
  styleUrl: './phone-status-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhoneStatusBar {
  private readonly serverState = inject(ServerStateStoreService);

  protected readonly icons = { faChevronUp, faDownload, faHdd, faUpload };
  protected readonly sheetOpen = signal(false);

  protected readonly down = computed(() =>
    formatBytesPerSec(Number(this.serverState.state()?.['dl_info_speed'] ?? 0)),
  );
  protected readonly up = computed(() =>
    formatBytesPerSec(Number(this.serverState.state()?.['up_info_speed'] ?? 0)),
  );
  protected readonly free = computed(() =>
    formatBytes(Number(this.serverState.state()?.['free_space_on_disk'] ?? 0)),
  );
}
