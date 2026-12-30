import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { faCheck, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import { BbTooltip } from '../../directives/bb-tooltip';
import { FILTER_NAME_MAX_LENGTH, SavedFilter } from '../../models/saved-filter.model';
import { SavedFiltersService } from '../../services/saved-filters.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { summarizeFilter } from '../../utils/saved-filter-summary';

/** Names the current filters to save them, or renames a saved one. */
@Component({
  selector: 'app-saved-filter-editor',
  imports: [AutofocusDirective, ReactiveFormsModule, TranslatePipe, BbBtnContent, BbTooltip],
  templateUrl: './saved-filter-editor.html',
  styleUrl: './saved-filter-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedFilterEditor implements OnInit {
  /** The filter to rename; without one the current filters are saved. */
  readonly filter = input<SavedFilter | null>(null);

  private readonly savedFilters = inject(SavedFiltersService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  protected readonly activeModal = inject(NgbActiveModal);

  protected readonly icon = { faCheck, faPlus, faXmark };
  protected readonly maxLength = FILTER_NAME_MAX_LENGTH;
  // What the dialog lists is what it saves, whatever changes behind it.
  private readonly serverId = inject(ServerStoreService).currentServerId();
  private readonly content = this.savedFilters.current();
  protected readonly summary = summarizeFilter(this.content, this.translateService);

  readonly nameControl = new FormControl('', { nonNullable: true });
  private readonly name = toSignal(this.nameControl.valueChanges, { initialValue: '' });
  private readonly saving = signal(false);

  protected readonly taken = computed(() =>
    this.savedFilters.nameTaken(this.name(), this.filter()?.id),
  );
  protected readonly canSave = computed(
    () => this.name().trim() !== '' && !this.taken() && !this.saving(),
  );

  ngOnInit(): void {
    const filter = this.filter();
    if (filter) this.nameControl.setValue(filter.name);
  }

  hasUnsavedChanges(): boolean {
    return this.nameControl.dirty;
  }

  async save(): Promise<void> {
    if (!this.canSave()) return;
    this.saving.set(true);
    const filter = this.filter();
    const name = this.nameControl.value;
    try {
      if (filter) await this.savedFilters.rename(filter.id, name, this.serverId);
      else await this.savedFilters.save(name, this.content, this.serverId);
      this.activeModal.close();
    } catch (error) {
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant('components.saved-filter.toast.save-failed'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
