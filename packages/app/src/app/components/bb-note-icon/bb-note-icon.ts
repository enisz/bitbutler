import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faNoteSticky } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../directives/bb-tooltip';
import { PlatformService } from '../../services/platform.service';
import { TorrentNotesService } from '../../services/torrent-notes.service';

/** Marks a torrent that has a note, which its tooltip shows. Without a note it is empty. */
@Component({
  selector: 'app-bb-note-icon',
  imports: [BbTooltip, FontAwesomeModule, TranslatePipe],
  template: `@if (text()) {
    <span
      class="bb-note-icon"
      role="img"
      [attr.aria-label]="'components.note-icon.label' | translate"
      [bbTooltip]="text()"
      multiline
      container="body"
      [disableTooltip]="isTouch()"
    >
      <fa-icon [icon]="icon"></fa-icon>
    </span>
  }`,
  styles: `
    .bb-note-icon {
      color: var(--bs-warning);
    }

    /* The yellow is too pale on a light background. */
    :host-context([data-bs-theme='light']) .bb-note-icon {
      color: color-mix(in srgb, var(--bs-warning) 30%, var(--bs-warning-text-emphasis));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbNoteIcon {
  readonly hash = input.required<string>();

  private readonly notes = inject(TorrentNotesService);
  protected readonly isTouch = inject(PlatformService).isTouch;
  protected readonly icon = faNoteSticky;

  protected readonly text = computed(() => this.notes.textOf(this.hash()));
}
