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
import { isWebAddress } from '../../utils/web-address';

/** Adds HTTP sources to a torrent, one per line, or edits the one given in `url`. */
@Component({
  selector: 'app-http-sources-editor',
  imports: [ReactiveFormsModule, TranslatePipe, BbBtnContent, AutofocusDirective],
  templateUrl: './http-sources-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HttpSourcesEditor implements OnInit, ClosableModal {
  public readonly hash = input.required<string>();
  public readonly url = input<string | null>(null);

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
  private readonly urls = computed(() => [...new Set(this.lines().filter(Boolean))]);

  /** The number of the first line that is not an address, or 0. */
  private readonly wrongLine = computed(
    () => this.lines().findIndex((line) => line && !isWebAddress(line)) + 1,
  );
  protected readonly errorLine = computed(() => (this.tried() ? this.wrongLine() : 0));

  protected readonly canSave = computed(
    () => !this.saving() && this.urls().length > 0 && this.urls()[0] !== this.url(),
  );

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
        await this.qbService.torrents.editWebSeed(
          serverId,
          this.hash(),
          from,
          this.urls()[0],
          options,
        );
      } else {
        await this.qbService.torrents.addWebSeeds(serverId, this.hash(), this.urls(), options);
      }
    } catch (err) {
      console.error(HttpSourcesEditor.name, 'save', err);
      this.toastService.danger(
        // The toast shows HTML, and the server repeats the address in its message.
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant(
          from !== null
            ? 'components.modals.http-sources-editor.toast.update-failed-title'
            : 'components.modals.http-sources-editor.toast.add-failed-title',
        ),
      );
      return;
    } finally {
      this.saving.set(false);
    }
    this.activeModal.close();
  }
}
