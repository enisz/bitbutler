import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbSectionCard } from '../../../../components/bb-section-card/bb-section-card';
import { NOTE_MAX_LENGTH } from '../../../../models/torrent-notes.model';
import { CommandBusService } from '../../../../services/command-bus.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { ToastService } from '../../../../services/toast.service';
import { TorrentNotesService } from '../../../../services/torrent-notes.service';

export const NOTE_SAVE_DELAY_MS = 600;

/** The note of the torrent. It saves itself. */
@Component({
  selector: 'app-note-card',
  imports: [BbSectionCard, TranslatePipe],
  templateUrl: './note-card.html',
  styleUrl: './note-card.scss',
  host: { '(document:visibilitychange)': 'flush()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NoteCard {
  readonly hash = input.required<string>();
  /** The window was opened for the note. */
  readonly focusOnOpen = input(false);

  private readonly notes = inject(TorrentNotesService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly serverId = inject(ServerStoreService).currentServerId();
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  protected readonly maxLength = NOTE_MAX_LENGTH;
  /** What is typed, until the field is left: saving trims the text, which must not move the caret. */
  private readonly draft = signal<string | null>(null);
  protected readonly text = computed(() => this.draft() ?? this.notes.textOf(this.hash()));
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    afterNextRender(() => {
      if (!this.focusOnOpen()) return;
      const field = this.field().nativeElement;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
      field.scrollIntoView?.({ block: 'center' });
    });

    // The window of a deleted torrent closes: what was just typed must not bring its note back.
    inject(CommandBusService)
      .commands$.pipe(takeUntilDestroyed())
      .subscribe((command) => {
        if (command.type === 'TORRENT_DELETED' && command.hash === this.hash()) this.cancel();
      });

    inject(DestroyRef).onDestroy(() => this.flush());
  }

  protected onInput(value: string): void {
    this.draft.set(value);
    this.cancel();
    this.timer = setTimeout(() => this.flush(), NOTE_SAVE_DELAY_MS);
  }

  protected async onBlur(): Promise<void> {
    const draft = this.draft();
    if (draft === null) return;
    this.cancel();
    if ((await this.save(draft)) && this.draft() === draft) this.draft.set(null);
  }

  protected flush(): void {
    if (this.timer === null) return;
    this.cancel();
    void this.save(this.draft() ?? '');
  }

  private cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private async save(text: string): Promise<boolean> {
    try {
      await this.notes.set(this.hash(), text, this.serverId);
      return true;
    } catch (error) {
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant('components.modals.torrent-details.general.note.save-failed'),
      );
      return false;
    }
  }
}
