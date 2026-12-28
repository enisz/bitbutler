import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { LocalTimestampPipe } from '../../pipes/local-timestamp-pipe';
import { ElectronService } from '../../services/electron.service';
import { BbLogo } from '../bb-logo/bb-logo';
import { BbSectionCard } from '../bb-section-card/bb-section-card';

interface AboutLink {
  testId: string;
  labelKey: string;
  text: string;
  url: string;
}

interface TechStackItem {
  name: string;
  purposeKey: string;
  version: string;
}

/** Logo, version, release details and project links, shared by the About dialog and settings pane. */
@Component({
  selector: 'app-about-content',
  imports: [
    BbSectionCard,
    LocalTimestampPipe,
    TimeagoPipe,
    BbLogo,
    TranslatePipe,
    FontAwesomeModule,
  ],
  templateUrl: './about-content.html',
  styleUrl: './about-content.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutContent {
  private readonly electronService = inject(ElectronService);

  /** In a settings pane, which has its own padding: no side padding of its own. */
  public readonly flush = input(false);

  public readonly version = this.electronService.getBitButlerVersion();
  public readonly releaseDate = this.electronService.getBitButlerReleaseDate();

  public readonly techStack: TechStackItem[] = [
    { name: 'Angular', purposeKey: 'angular', version: 'v22.1.3' },
    { name: 'Electron', purposeKey: 'electron', version: 'v43.4.1' },
    { name: 'SQLite', purposeKey: 'sqlite', version: 'v13.0.3' },
    { name: 'ag-Grid', purposeKey: 'ag-grid', version: 'v36.1.0' },
    { name: 'TypeScript', purposeKey: 'typescript', version: 'v6.0.3' },
  ];

  public readonly links: AboutLink[] = [
    {
      testId: 'about-link-source',
      labelKey: 'source',
      text: 'github.com/enisz/bitbutler',
      url: 'https://github.com/enisz/bitbutler',
    },
    {
      testId: 'about-link-author',
      labelKey: 'author',
      text: '@enisz',
      url: 'https://github.com/enisz',
    },
  ];

  public readonly icons = { faArrowUpRightFromSquare };

  public openExternalUrl(url: string): void {
    this.electronService.openExternalUrl(url);
  }

  public goToRelease(): void {
    this.electronService.goToRelease();
  }
}
