import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import type { HostPlatform, Release, ReleaseAsset } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowUpRightFromSquare,
  faArrowsRotate,
  faCircleInfo,
  faCloudArrowDown,
  faDownload,
  faForward,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { MarkdownComponent } from 'ngx-markdown';
import { TimeagoPipe } from 'ngx-timeago';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbCallout } from '../../../components/bb-callout/bb-callout';
import { BbProgress } from '../../../components/bb-progress/bb-progress';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { normalizeVersionTag } from '../../../models/update-settings.model';
import { formatBytes } from '../../../pipes/format-bytes';
import { LocalTimestampPipe } from '../../../pipes/local-timestamp-pipe';
import { ElectronService } from '../../../services/electron.service';
import { UpdateCheckService } from '../../../services/update-check.service';
import { UpdaterService } from '../../../services/updater.service';
import { GeneralSettingsFormService } from '../general-settings-form.service';

/** How many releases are always open; older ones sit behind one row. */
const OPEN_RELEASES = 3;

const PLATFORM_EXTENSIONS: Partial<Record<HostPlatform, string[]>> = {
  win32: ['.exe', '.zip'],
  linux: ['.appimage', '.deb', '.rpm', '.snap', '.tar.gz'],
};

type ResultState = 'error' | 'up-to-date' | 'skipped' | 'available' | 'downloading';

/** The installed version, the search for a new one and what it found. */
@Component({
  selector: 'app-updates',
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    FontAwesomeModule,
    TranslatePipe,
    MarkdownComponent,
    LocalTimestampPipe,
    TimeagoPipe,
    BbBtnContent,
    BbCallout,
    BbProgress,
    BbSectionCard,
    BbSwitch,
  ],
  templateUrl: './updates.html',
  styleUrl: './updates.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Updates {
  private readonly electronService = inject(ElectronService);
  private readonly formService = inject(GeneralSettingsFormService);
  protected readonly updateCheck = inject(UpdateCheckService);
  protected readonly updater = inject(UpdaterService);

  protected readonly icons = {
    faArrowUpRightFromSquare,
    faArrowsRotate,
    faCircleInfo,
    faCloudArrowDown,
    faDownload,
    faForward,
    faTriangleExclamation,
    faXmark,
  };

  protected readonly form = this.formService.form;
  protected readonly settingsLoaded = this.formService.loaded;
  protected readonly version = this.electronService.getBitButlerVersion();
  protected readonly releaseDate = this.electronService.getBitButlerReleaseDate();
  private readonly platform = signal<HostPlatform | null>(null);

  protected readonly checkDisabled = computed(() => {
    const status = this.updater.status();
    return this.updateCheck.checking() || (status !== 'idle' && status !== 'error');
  });

  /** What the result card shows; `null` before the first check and while one runs. */
  protected readonly state = computed<ResultState | null>(() => {
    const status = this.updater.status();
    if (status === 'error') return 'error';
    if (status !== 'idle') return 'downloading';
    // Gone while searching, so that the card that comes back is clearly the new answer.
    if (this.updateCheck.checking()) return null;
    if (this.updateCheck.error() !== null) return 'error';

    const result = this.updateCheck.result();
    if (!result) return null;
    if (!result.updateAvailable || !result.releases?.length) return 'up-to-date';
    return this.updateCheck.latestSkipped() ? 'skipped' : 'available';
  });

  protected readonly errorText = computed(() =>
    this.updater.status() === 'error' ? this.updater.errorMessage() : this.updateCheck.error(),
  );

  private readonly releases = computed<Release[]>(() => this.updateCheck.result()?.releases ?? []);
  protected readonly latest = computed<Release | null>(() => this.releases()[0] ?? null);
  protected readonly latestVersion = computed(() =>
    normalizeVersionTag(this.latest()?.tag_name ?? ''),
  );
  protected readonly currentVersion = computed(() =>
    normalizeVersionTag(this.updateCheck.result()?.currentVersion ?? this.version ?? ''),
  );

  /** A new answer starts folded again. */
  protected readonly showEarlier = linkedSignal({
    source: this.releases,
    computation: () => false,
  });
  protected readonly shownReleases = computed(() =>
    this.showEarlier() ? this.releases() : this.releases().slice(0, OPEN_RELEASES),
  );
  protected readonly earlierCount = computed(
    () => this.releases().length - this.shownReleases().length,
  );

  protected readonly assets = computed<ReleaseAsset[]>(() => {
    const assets = this.latest()?.assets ?? [];
    const platform = this.platform();
    const extensions = platform ? PLATFORM_EXTENSIONS[platform] : undefined;
    if (!extensions) return assets;

    const matched = assets.filter((asset) =>
      extensions.some((extension) => asset.name.toLowerCase().endsWith(extension)),
    );
    return matched.length > 0 ? matched : assets;
  });

  /** On a phone Android installs the update, not the app itself. */
  protected readonly installedByAndroid = computed(
    () => this.updater.capability()?.installKind === 'apk',
  );

  protected readonly codeSigningNoticeKey = computed(() => {
    const platform = this.platform();
    const variant = platform === 'win32' || platform === 'linux' ? platform : 'default';
    return `pages.settings.tab.updates.code-signing-notice.${variant}`;
  });

  protected readonly percent = computed(() => Math.round(this.updater.progress()));
  protected readonly transferred = computed(() => formatBytes(this.updater.transferred()));
  protected readonly total = computed(() => formatBytes(this.updater.total()));

  constructor() {
    void this.electronService.getPlatform().then((platform) => this.platform.set(platform));
  }

  protected check(): void {
    void this.updateCheck.check();
  }

  protected skip(): void {
    void this.updateCheck.skipLatest();
  }

  protected size(asset: ReleaseAsset): string {
    return formatBytes(asset.size);
  }

  protected openReleasePage(): void {
    const url = this.latest()?.html_url;
    if (url) this.electronService.openExternalUrl(url);
  }

  protected download(asset: ReleaseAsset): void {
    this.electronService.openExternalUrl(asset.browser_download_url);
  }

  protected versionOf(release: Release): string {
    return normalizeVersionTag(release.tag_name);
  }

  protected cleanedBody(release: Release): string {
    return (release.body || '').replace(/^#+\s*What's\s*Changed\s*\r?\n/i, '').trim();
  }
}
