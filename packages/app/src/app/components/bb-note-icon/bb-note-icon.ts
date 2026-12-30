import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faNoteSticky } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../directives/bb-tooltip';
import { FilterService } from '../../services/filter.service';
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
      [class.bb-note-icon--match]="matches()"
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
      padding: 0 3px;
      border-radius: 4px;
      color: var(--bs-warning);
    }

    .bb-note-icon--match {
      background-color: color-mix(in srgb, var(--bs-warning) 30%, transparent);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbNoteIcon {
  readonly hash = input.required<string>();

  private readonly notes = inject(TorrentNotesService);
  private readonly filterService = inject(FilterService);
  protected readonly isTouch = inject(PlatformService).isTouch;
  protected readonly icon = faNoteSticky;

  protected readonly text = computed(() => this.notes.textOf(this.hash()));
  protected readonly matches = computed(
    () => !!this.filterService.external().noteHashes?.has(this.hash()),
  );
}
