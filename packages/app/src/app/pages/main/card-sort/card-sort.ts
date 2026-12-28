import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faArrowDown, faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { DropdownBack } from '../../../directives/dropdown-back';
import { CARD_SORT_KEYS } from '../../../models/torrent-list-grid.model';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { fitToViewport } from '../../../utils/dropdown-popper';

/** The sort control above the cards on a tablet and a desktop. */
@Component({
  selector: 'app-card-sort',
  imports: [FontAwesomeModule, NgbDropdownModule, DropdownBack, TranslatePipe],
  templateUrl: './card-sort.html',
  styleUrl: './card-sort.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardSort {
  private readonly listState = inject(TorrentListStateService);

  protected readonly keys = CARD_SORT_KEYS;
  protected readonly icons = { faArrowDown, faArrowUp };
  protected readonly fitToViewport = fitToViewport;
  protected readonly sort = this.listState.sort;

  protected select(key: (typeof CARD_SORT_KEYS)[number]): void {
    void this.listState.setSort(key);
  }
}
