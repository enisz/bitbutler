import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { AutofocusDirective } from '../../directives/autofocus';
import { BbBtnContent } from '../bb-btn-content/bb-btn-content';
import { AboutContent } from './about-content';
import { AboutLinks } from './about-links';

@Component({
  selector: 'app-about',
  imports: [AboutContent, AboutLinks, AutofocusDirective, BbBtnContent, TranslatePipe],
  templateUrl: './about.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class About {
  public readonly activeModal = inject(NgbActiveModal);
  public readonly icons = { faXmark };
}
