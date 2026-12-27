import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { faFloppyDisk, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { CategorySelect } from '../../components/category-select/category-select';
import { BbTooltip } from '../../directives/bb-tooltip';
import { Torrent } from '../../models/torrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-set-torrent-category',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    CommonModule,
    CategorySelect,
    BbTooltip,
    TranslatePipe,
    BbBtnContent,
  ],
  templateUrl: './set-torrent-category.html',
  styleUrl: './set-torrent-category.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetTorrentCategory implements OnInit {
  readonly torrent = input.required<Torrent>();
  readonly hashes = input<string[]>([]);

  private readonly serverStoreService = inject(ServerStoreService);
  public readonly activeModal = inject(NgbActiveModal);
  public readonly qbService = inject(QbService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  private readonly categorySelect = viewChild(CategorySelect);

  public icons = { faFloppyDisk, faXmark };

  public readonly selected = computed(() => this.hashes().length);
  public saving = false;
  public setTorrentCategoryForm = new FormGroup({
    category: new FormControl(''),
  });

  public ngOnInit(): void {
    this.setTorrentCategoryForm.get('category')?.patchValue(this.torrent().category);
  }

  public async handleSubmit(): Promise<void> {
    this.saving = true;

    if (!(await this.categorySelect()?.ensureCategoryExists())) {
      this.saving = false;
      return;
    }

    const category = this.setTorrentCategoryForm.get('category')?.value || '';
    const serverId = this.serverStoreService.currentServerId() ?? '';

    try {
      await this.qbService.torrents.setCategory(serverId, this.hashes(), category);
      this.activeModal.close();
    } catch (error: unknown) {
      console.error(
        SetTorrentCategory.name,
        'handleSubmit',
        'Failed to set torrent category!',
        error,
      );
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant(
          'components.modals.set-torrent-category.toast.set-failed-title',
        ),
      );
    } finally {
      this.saving = false;
    }
  }

  public hasUnsavedChanges(): boolean {
    return this.setTorrentCategoryForm.dirty;
  }

  public canSave(): boolean {
    return this.setTorrentCategoryForm.valid && this.setTorrentCategoryForm.dirty && !this.saving;
  }
}
