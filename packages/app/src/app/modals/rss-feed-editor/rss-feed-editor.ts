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
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { faFloppyDisk, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import type { ClosableModal } from '../../models/guardable-modal.interface';
import type { RssFeed } from '../../models/rss.model';
import { RssStoreService } from '../../services/rss-store.service';

const ADDRESS = /^https?:\/\/[^/?#\s]\S*$/i;

/** Adds a feed, or renames the one it is given. */
@Component({
  selector: 'app-rss-feed-editor',
  imports: [AutofocusDirective, BbBtnContent, ReactiveFormsModule, TranslatePipe],
  templateUrl: './rss-feed-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RssFeedEditor implements OnInit, ClosableModal {
  public readonly feed = input<RssFeed | null>(null);

  private readonly store = inject(RssStoreService);
  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly icons = { faFloppyDisk, faPlus, faXmark };

  public readonly form = new FormGroup({
    url: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly saving = signal(false);
  /** Nothing is called wrong while it is still being typed, only once a save was tried. */
  private readonly tried = signal(false);

  private readonly url = computed(() => this.value().url?.trim() ?? '');
  private readonly name = computed(() => this.value().name?.trim() ?? '');
  protected readonly error = computed<'invalid' | 'present' | null>(() => {
    if (!this.tried() || this.feed()) return null;
    if (!ADDRESS.test(this.url())) return 'invalid';
    return this.store.feeds().some((feed) => feed.url === this.url()) ? 'present' : null;
  });
  protected readonly canSave = computed(() => {
    if (this.saving()) return false;
    const feed = this.feed();
    return feed ? this.name() !== '' && this.name() !== feed.name : this.url() !== '';
  });

  public ngOnInit(): void {
    this.form.controls.name.setValue(this.feed()?.name ?? '');
  }

  public hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  public isBusy(): boolean {
    return this.saving();
  }

  public async save(): Promise<void> {
    if (!this.canSave()) return;
    this.tried.set(true);
    if (this.error()) return;

    const feed = this.feed();
    this.saving.set(true);
    const saved = feed
      ? await this.store.renameFeed(feed, this.name())
      : await this.store.addFeed(this.url(), this.name());
    this.saving.set(false);
    if (saved) this.activeModal.close();
  }
}
