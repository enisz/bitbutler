import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { faGithub } from '@fortawesome/free-brands-svg-icons';
import { faUser } from '@fortawesome/free-solid-svg-icons';
import { ElectronService } from '../../services/electron.service';
import { BbBtnContent } from '../bb-btn-content/bb-btn-content';

@Component({
  selector: 'app-about-links',
  imports: [BbBtnContent],
  template: `
    <button
      type="button"
      class="btn btn-sm btn-split btn-secondary"
      (click)="openExternalUrl('https://github.com/enisz/bitbutler')"
    >
      <bb-btn-content [icon]="icons.faGithub" text="github@bitbutler" position="end" />
    </button>
    <button
      type="button"
      class="btn btn-sm btn-split btn-secondary"
      (click)="openExternalUrl('https://github.com/enisz')"
    >
      <bb-btn-content [icon]="icons.faUser" text="@enisz" position="end" />
    </button>
  `,
  host: { class: 'd-flex flex-wrap gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutLinks {
  private readonly electronService = inject(ElectronService);

  public readonly icons = { faGithub, faUser };

  public openExternalUrl(url: string): void {
    this.electronService.openExternalUrl(url);
  }
}
