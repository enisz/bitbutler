import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import { ClosableModal } from '../../models/guardable-modal.interface';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { escapeHtml } from '../../utils/escape-html';
import { normalizeIp } from '../../utils/ip-address';
import { isPeerAddress } from '../../utils/peer-address';

const TOAST = 'components.modals.peers-editor.toast';

/** The IP address of `1.2.3.4:6881` or `[2001:db8::1]:6881`, as the server writes it. */
const ipOf = (peer: string): string | null =>
  normalizeIp(peer.slice(0, peer.lastIndexOf(':')).replace(/^\[|\]$/g, ''));

/** Adds peers to a torrent, one per line. */
@Component({
  selector: 'app-peers-editor',
  imports: [ReactiveFormsModule, TranslatePipe, BbBtnContent, AutofocusDirective],
  templateUrl: './peers-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeersEditor implements ClosableModal {
  public readonly hash = input.required<string>();

  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly icons = { faPlus, faXmark };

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
  private readonly peers = computed(() => [...new Set(this.lines().filter(Boolean))]);
  /** The number of the first line that is not an address, or 0. */
  private readonly wrongLine = computed(
    () => this.lines().findIndex((line) => line && !isPeerAddress(line)) + 1,
  );
  protected readonly errorLine = computed(() => (this.tried() ? this.wrongLine() : 0));
  /** The banned addresses among them, until the text is changed. */
  protected readonly banned = linkedSignal<string, string[]>({
    source: this.value,
    computation: () => [],
  });
  protected readonly canSave = computed(() => !this.saving() && this.peers().length > 0);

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

    this.saving.set(true);
    try {
      // The server takes a banned peer without a word, but never connects to it.
      const { banned_IPs } = await this.qbService.app.preferences(serverId, {
        suppressErrors: true,
      });
      const bans = new Set((banned_IPs ?? '').split('\n'));
      const banned = this.peers().filter((peer) => bans.has(ipOf(peer) ?? ''));
      if (banned.length > 0) {
        this.banned.set(banned);
        return;
      }
      const { added, failed } = await this.qbService.torrents.addPeers(
        serverId,
        this.hash(),
        this.peers(),
        { suppressErrors: true },
      );
      if (added === 0) throw new Error(this.translateService.instant(`${TOAST}.refused`));
      // They are listed only once they are connected, which can take long or never happen.
      if (failed > 0) {
        this.toastService.warning(
          this.translateService.instant(`${TOAST}.some`, { added, failed }),
          this.translateService.instant(`${TOAST}.some-title`),
        );
      } else {
        this.toastService.success(
          this.translateService.instant(`${TOAST}.added`),
          this.translateService.instant(`${TOAST}.added-title`),
        );
      }
    } catch (err) {
      console.error(PeersEditor.name, 'save', err);
      this.toastService.danger(
        escapeHtml(err instanceof Error ? err.message : String(err)),
        this.translateService.instant(`${TOAST}.failed-title`),
      );
      return;
    } finally {
      this.saving.set(false);
    }
    this.activeModal.close();
  }
}
