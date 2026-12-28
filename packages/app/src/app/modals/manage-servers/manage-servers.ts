import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { ServersManager } from '../../components/managers/servers-manager/servers-manager';

/** The servers manager as a dialog, for the login page where settings are out of reach. */
@Component({
  selector: 'app-manage-servers',
  imports: [ServersManager, TranslatePipe, BbBtnContent],
  templateUrl: './manage-servers.html',
  styleUrl: './manage-servers.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageServers {
  public readonly hideConnect = input(false);

  protected readonly activeModal = inject(NgbActiveModal);
  public readonly icons = { faXmark };
}
