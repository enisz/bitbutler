import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { faCircleInfo, faTrashCan, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { BbCallout } from '../../components/bb-callout/bb-callout';
import { BbCheckbox } from '../../components/form-controls/bb-checkbox/bb-checkbox';
import { AutofocusDirective } from '../../directives/autofocus';
import { Torrent } from '../../models/torrent.model';
import { FilesizePipe } from '../../pipes/filesize-pipe';
import { SelectionStoreService } from '../../services/selection-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';

@Component({
  selector: 'app-delete-torrent',
  standalone: true,
  imports: [
    BbCheckbox,
    ReactiveFormsModule,
    CommonModule,
    AutofocusDirective,
    TranslatePipe,
    FilesizePipe,
    BbBtnContent,
    BbCallout,
  ],
  templateUrl: './delete-torrent.html',
  styleUrl: './delete-torrent.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keyup)': 'onKeyUp($event)',
  },
})
export class DeleteTorrent implements OnInit {
  readonly defaultRemoveFiles = input(false);
  readonly hashes = input<string[] | undefined>(undefined);
  private readonly activeModal = inject(NgbActiveModal);

  private readonly selectionStore = inject(SelectionStoreService);
  private readonly torrentStore = inject(TorrentStoreService);

  public icons = { faTrashCan, faXmark, faCircleInfo };

  readonly selected = computed<Torrent[]>(() => {
    const override = this.hashes();
    if (!override) return this.selectionStore.selected();

    const torrentsMap = this.torrentStore.torrentsMap();
    return override.map((hash) => torrentsMap.get(hash)).filter((t): t is Torrent => !!t);
  });
  readonly totalSize = computed(() => this.selected().reduce((sum, t) => sum + t.size, 0));

  public deleteForm!: FormGroup;

  public ngOnInit(): void {
    this.deleteForm = new FormGroup({
      removeFiles: new FormControl(this.defaultRemoveFiles()),
    });
  }

  public closeModal(): void {
    this.activeModal.close({ removeFiles: !!this.deleteForm.get('removeFiles')?.value });
  }

  // Del opened this dialog (on key up), so Del again deletes. Cancel keeps the focus, so a stray
  // Enter deletes nothing. The list listens for Del on window: once this dialog has closed, the
  // same key would open a new one, so it stops here.
  public onKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Delete' || event.ctrlKey || event.altKey || event.metaKey) return;
    event.stopPropagation();
    this.closeModal();
  }

  public dismissModal(): void {
    this.activeModal.dismiss();
  }
}
