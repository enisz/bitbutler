import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { version as angularVersion } from '@angular/core/package.json';
import { version as capacitorVersion } from '@capacitor/core/package.json';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { version as agGridVersion } from 'ag-grid-angular/package.json';
import { version as sqliteVersion } from 'better-sqlite3/package.json';
import { TimeagoPipe } from 'ngx-timeago';
import { version as typescriptVersion } from 'typescript/package.json';
import { version as electronVersion } from 'electron/package.json';
import { LocalTimestampPipe } from '../../pipes/local-timestamp-pipe';
import { ElectronService } from '../../services/electron.service';
import { PlatformService } from '../../services/platform.service';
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

  /** The installed versions, put in by the build. The Android app has neither Electron nor SQLite. */
  public readonly techStack: TechStackItem[] = [
    { name: 'Angular', purposeKey: 'angular', version: `v${angularVersion}` },
    ...(inject(PlatformService).platform === 'mobile'
      ? [{ name: 'Capacitor', purposeKey: 'capacitor', version: `v${capacitorVersion}` }]
      : [
          { name: 'Electron', purposeKey: 'electron', version: `v${electronVersion}` },
          { name: 'SQLite', purposeKey: 'sqlite', version: `v${sqliteVersion}` },
        ]),
    { name: 'ag-Grid', purposeKey: 'ag-grid', version: `v${agGridVersion}` },
    { name: 'TypeScript', purposeKey: 'typescript', version: `v${typescriptVersion}` },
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
