import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faFilter, faXmark } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { FilterService } from '../../../services/filter.service';

/** Names the filter that has no place in the sidebar, and takes it off. */
@Component({
  selector: 'app-special-filter-bar',
  imports: [FontAwesomeModule, TranslatePipe],
  templateUrl: './special-filter-bar.html',
  styleUrl: './special-filter-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpecialFilterBar {
  private readonly filterService = inject(FilterService);

  protected readonly icons = { faFilter, faXmark };
  protected readonly special = computed(() => this.filterService.external().special ?? null);
  protected readonly count = computed(() => this.filterService.external().specialHashes?.size ?? 0);

  protected clear(): void {
    this.filterService.setSpecial(null);
  }
}
