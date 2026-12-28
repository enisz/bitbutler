import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { IconDefinition, faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { BbCallout } from '../../components/bb-callout/bb-callout';
import { AutofocusDirective } from '../../directives/autofocus';
import type { ConfirmCallout } from '../../services/confirm.service';

@Component({
  selector: 'app-confirm',
  standalone: true,
  imports: [TranslatePipe, AutofocusDirective, BbBtnContent, BbCallout],
  templateUrl: './confirm.html',
  styleUrl: './confirm.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Confirm {
  public readonly activeModal = inject(NgbActiveModal);

  readonly title = input('components.modals.confirm.title');
  readonly titleParams = input<object>({});
  readonly message = input('components.modals.confirm.message');
  readonly messageParams = input<object>({});
  readonly btnOkText = input('general.button.ok');
  readonly btnCancelText = input('general.button.cancel');
  readonly okIcon = input<IconDefinition>(faCheck);
  /** `primary` for a question that is not about losing something. */
  public readonly okVariant = input<'danger' | 'primary'>('danger');
  readonly cancelIcon = input<IconDefinition>(faXmark);
  readonly callout = input<ConfirmCallout | null>(null);
}
