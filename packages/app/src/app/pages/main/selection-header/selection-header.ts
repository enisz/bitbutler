import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';

/** Replaces the top bar while torrents are being selected by touch. */
@Component({
  selector: 'app-selection-header',
  imports: [FontAwesomeModule, TranslatePipe],
  templateUrl: './selection-header.html',
  styleUrl: './selection-header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectionHeader {
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly listState = inject(TorrentListStateService);

  public readonly count = computed(() => this.selectionStore.selected().length);
  protected readonly icons = { faXmark };

  protected selectAll(): void {
    this.listState.selectAll();
  }

  protected clear(): void {
    this.listState.clearSelection();
  }
}
