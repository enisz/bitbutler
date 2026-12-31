import { NgTemplateOutlet } from '@angular/common';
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
import {
  NgLabelTemplateDirective,
  NgOptionTemplateDirective,
  NgSelectComponent,
} from '@ng-select/ng-select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import { ClosableModal } from '../../models/guardable-modal.interface';
import { QbTorrentTracker } from '../../models/qbittorrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { escapeHtml } from '../../utils/escape-html';
import { inNewTiers, isTrackerAddress, newTrackers, trackerHost } from '../../utils/trackers';

/** The choice that gives every new tracker a tier of its own. */
export const NEW_TIER = -1;

/** Adds trackers to a torrent, one per line, or edits `url`. */
@Component({
  selector: 'app-trackers-editor',
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    NgSelectComponent,
    NgLabelTemplateDirective,
    NgOptionTemplateDirective,
    TranslatePipe,
    BbBtnContent,
    AutofocusDirective,
  ],
  templateUrl: './trackers-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackersEditor implements OnInit, ClosableModal {
  public readonly hash = input.required<string>();
  public readonly url = input<string | null>(null);
  /** The trackers that the torrent has already; they are left out. */
  public readonly trackers = input<QbTorrentTracker[]>([]);

  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly newTier = NEW_TIER;
  protected readonly icons = { faFloppyDisk, faPlus, faXmark };

  protected readonly isEditMode = computed(() => this.url() !== null);
  public readonly control = new FormControl('', { nonNullable: true });
  public readonly tier = new FormControl(NEW_TIER, { nonNullable: true });
  protected readonly chosenTier = toSignal(this.tier.valueChanges, { initialValue: NEW_TIER });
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
  protected readonly fresh = computed(() =>
    newTrackers(
      this.trackers().map(({ url }) => url),
      this.filled(),
    ),
  );
  protected readonly skipped = computed(() =>
    this.wrongLine() ? 0 : this.filled().length - this.fresh().length,
  );

  /** A new tier, then those of the torrent with the hosts on them. */
  protected readonly tiers = computed(() => {
    const hosts = new Map<number, Set<string>>();
    for (const { tier, url } of this.trackers()) {
      hosts.set(tier, (hosts.get(tier) ?? new Set()).add(trackerHost(url)));
    }
    return [
      { tier: NEW_TIER, hosts: '' },
      ...[...hosts]
        .sort(([a], [b]) => a - b)
        .map(([tier, names]) => ({ tier, hosts: [...names].join(', ') })),
    ];
  });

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

  /** The new addresses after the empty lines that lead to their tier. */
  private addresses(): string[] {
    const tier = this.tier.value;
    return tier === NEW_TIER
      ? inNewTiers(this.fresh(), this.trackers())
      : [...Array<string>(tier).fill(''), ...this.fresh()];
  }

  public ngOnInit(): void {
    this.control.setValue(this.url() ?? '');
  }

  public hasUnsavedChanges(): boolean {
    return this.control.dirty || this.tier.dirty;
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
        await this.qbService.torrents.addTrackers(serverId, this.hash(), this.addresses(), options);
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
