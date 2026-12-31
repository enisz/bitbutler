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
import { faFloppyDisk, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import { ClosableModal } from '../../models/guardable-modal.interface';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { escapeHtml } from '../../utils/escape-html';
import { isTrackerAddress, newTrackers } from '../../utils/trackers';

/** Adds trackers to a torrent, one per line with an empty line between tiers, or edits `url`. */
@Component({
  selector: 'app-trackers-editor',
  imports: [ReactiveFormsModule, TranslatePipe, BbBtnContent, AutofocusDirective],
  templateUrl: './trackers-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackersEditor implements OnInit, ClosableModal {
  public readonly hash = input.required<string>();
  public readonly url = input<string | null>(null);
  /** The addresses that the torrent has already; they are left out. */
  public readonly known = input<string[]>([]);

  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly icons = { faFloppyDisk, faPlus, faXmark };

  protected readonly isEditMode = computed(() => this.url() !== null);
  public readonly control = new FormControl('', { nonNullable: true });
  private readonly value = toSignal(this.control.valueChanges, { initialValue: '' });
  protected readonly saving = signal(false);
  /** Nothing is called wrong while it is still being typed, only once a save was tried. */
  private readonly tried = signal(false);

  private readonly lines = computed(() =>
    this.value()
      .split('\n')
      .map((line) => line.trim()),
  );
  private readonly filled = computed(() => this.lines().filter(Boolean));
  protected readonly fresh = computed(() => newTrackers(this.known(), this.filled()));
  protected readonly skipped = computed(() =>
    this.wrongLine() ? 0 : this.filled().length - this.fresh().length,
  );

  /** The number of the first line that is not an address, or 0. */
  private readonly wrongLine = computed(
    () => this.lines().findIndex((line) => line && !isTrackerAddress(line)) + 1,
  );
  protected readonly errorLine = computed(() => (this.tried() ? this.wrongLine() : 0));

  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      (this.isEditMode()
        ? this.filled().length > 0 && this.filled()[0] !== this.url()
        : this.fresh().length > 0 || this.wrongLine() > 0),
  );

  /** The new addresses, with the empty lines that part the tiers. */
  private tiers(): string[] {
    const fresh = new Set(this.fresh());
    return this.lines().filter((line) => !line || fresh.delete(line));
  }

  public ngOnInit(): void {
    this.control.setValue(this.url() ?? '');
  }

  public hasUnsavedChanges(): boolean {
    return this.control.dirty;
  }

  public isBusy(): boolean {
    return this.saving();
  }

  public async save(): Promise<void> {
    if (!this.canSave()) return;
    this.tried.set(true);
    const serverId = this.serverStoreService.currentServerId();
    if (this.wrongLine() || !serverId) return;

    const from = this.url();
    const options = { suppressErrors: true };
    this.saving.set(true);
    try {
      if (from !== null) {
        await this.qbService.torrents.editTracker(
          serverId,
          this.hash(),
          from,
          this.filled()[0],
          options,
        );
      } else {
        await this.qbService.torrents.addTrackers(serverId, this.hash(), this.tiers(), options);
      }
    } catch (err) {
      console.error(TrackersEditor.name, 'save', err);
      this.toastService.danger(
        // The toast shows HTML, and the server repeats the address in its message.
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant(
          from !== null
            ? 'components.modals.trackers-editor.toast.update-failed-title'
            : 'components.modals.trackers-editor.toast.add-failed-title',
        ),
      );
      return;
    } finally {
      this.saving.set(false);
    }
    this.activeModal.close();
  }
}
