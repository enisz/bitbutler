import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { faPlus, faRightLeft, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';
import { TrackerChanges, maskTracker } from '../../utils/trackers';

/** Asks before the trackers of a private torrent change. Closes with true on a yes. */
@Component({
  selector: 'app-tracker-changes-dialog',
  imports: [TranslatePipe, BbBtnContent, AutofocusDirective],
  templateUrl: './tracker-changes-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackerChangesDialog {
  public readonly changes = input<TrackerChanges>({ replace: [], add: [] });

  protected readonly activeModal = inject(NgbActiveModal);
  protected readonly icons = { faPlus, faRightLeft, faXmark };

  protected readonly replaces = computed(() => this.changes().replace.length > 0);
  protected readonly fields = computed(() =>
    [
      ...this.changes().replace.flatMap(({ from, to }) => [
        { label: 'current', url: from },
        { label: 'in-file', url: to },
      ]),
      ...this.changes().add.map((url) => ({ label: 'new', url })),
    ].map(({ label, url }, index) => ({
      id: `tracker-change-${index}`,
      label,
      url: maskTracker(url),
    })),
  );
}
