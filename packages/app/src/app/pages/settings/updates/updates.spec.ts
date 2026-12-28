import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import type { UpdateCapability, UpdateCheckResponse } from '@bitbutler/shared';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { provideMarkdown } from 'ngx-markdown';
import { TimeagoIntl, provideTimeago } from 'ngx-timeago';
import { ElectronService } from '../../../services/electron.service';
import { UpdateCheckService } from '../../../services/update-check.service';
import { UpdaterService, UpdaterStatus } from '../../../services/updater.service';
import { GeneralSettingsFormService } from '../general-settings-form.service';
import { Updates } from './updates';

const release = (version: string, body: string | null = `- fix ${version}`) => ({
  id: Number(version.replace(/\D/g, '')),
  tag_name: `v${version}`,
  html_url: `https://example.test/releases/v${version}`,
  published_at: '2026-12-01T10:00:00Z',
  body,
  assets: [] as { id: number; name: string; size: number; browser_download_url: string }[],
});

const found = (releases: ReturnType<typeof release>[]) =>
  ({ updateAvailable: true, currentVersion: '2.0.6', releases }) as unknown as UpdateCheckResponse;

const many = (count: number) =>
  Array.from({ length: count }, (_, index) => release(`2.${count - index}.0`));

describe('Updates', () => {
  let fixture: ComponentFixture<Updates>;
  let check: ReturnType<typeof vi.fn>;
  let skipLatest: ReturnType<typeof vi.fn>;
  let updateNow: ReturnType<typeof vi.fn>;
  let cancelDownload: ReturnType<typeof vi.fn>;
  let openExternalUrl: ReturnType<typeof vi.fn>;
  let platform: string;
  const checking = signal(false);
  const result = signal<UpdateCheckResponse | null>(null);
  const error = signal<string | null>(null);
  const lastCheckedAt = signal<number | null>(null);
  const latestSkipped = signal(false);
  const capability = signal<UpdateCapability | null>(null);
  const status = signal<UpdaterStatus>('idle');
  const progress = signal(0);
  const errorMessage = signal<string | null>(null);

  const root = () => fixture.nativeElement as HTMLElement;
  const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
    root().querySelector<T>(`[data-testid="${id}"]`);
  const allById = (id: string) => Array.from(root().querySelectorAll(`[data-testid="${id}"]`));

  const create = async () => {
    fixture = TestBed.createComponent(Updates);
    TestBed.inject(TranslateService).setTranslation('us', {
      'pages.settings.tab.updates.result.downloading-sub': '{{ percent }}%',
    });
    TestBed.inject(TranslateService).use('us');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    checking.set(false);
    result.set(null);
    error.set(null);
    lastCheckedAt.set(null);
    latestSkipped.set(false);
    capability.set({ mode: 'self', installKind: 'nsis' });
    status.set('idle');
    progress.set(0);
    errorMessage.set(null);
    platform = 'win32';
    check = vi.fn().mockResolvedValue(null);
    skipLatest = vi.fn().mockResolvedValue(undefined);
    updateNow = vi.fn();
    cancelDownload = vi.fn();
    openExternalUrl = vi.fn();

    TestBed.configureTestingModule({
      imports: [Updates],
      providers: [
        provideTranslateService(),
        provideMarkdown(),
        provideTimeago({ intl: { provide: TimeagoIntl, useClass: TimeagoIntl } }),
        {
          provide: UpdateCheckService,
          useValue: {
            checking,
            result,
            error,
            lastCheckedAt,
            latestSkipped,
            check,
            skipLatest,
          },
        },
        {
          provide: UpdaterService,
          useValue: {
            capability,
            status,
            progress,
            transferred: signal(1024),
            total: signal(2048),
            errorMessage,
            updateNow,
            cancelDownload,
          },
        },
        {
          provide: ElectronService,
          useValue: {
            getBitButlerVersion: () => '2.0.6',
            getBitButlerReleaseDate: () => 1_760_000_000,
            getPlatform: () => Promise.resolve(platform),
            openExternalUrl,
          },
        },
        {
          provide: GeneralSettingsFormService,
          useValue: {
            form: new FormGroup({
              behavior: new FormGroup({
                automaticUpdate: new FormControl(true, { nonNullable: true }),
              }),
            }),
            loaded: signal(true),
          },
        },
      ],
    });
  });

  it('shows the installed version and install kind', async () => {
    await create();

    expect(root().textContent).toContain('v2.0.6');
    expect(root().textContent).toContain('pages.settings.tab.updates.install-kind.nsis');
  });

  it('holds the automatic check switch', async () => {
    await create();

    expect(root().querySelector('#automatic-update')).not.toBeNull();
  });

  it('says when it has not checked yet, and when it last did', async () => {
    await create();
    expect(root().textContent).toContain('pages.settings.tab.updates.search.never');

    lastCheckedAt.set(1_760_000_000);
    fixture.detectChanges();

    expect(root().textContent).toContain('pages.settings.tab.updates.search.last-checked');
  });

  it('adds how long ago the last check was', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z'), toFake: ['Date'] });
    try {
      lastCheckedAt.set(Math.floor(new Date('2026-12-01T10:00:00Z').getTime() / 1000));
      await create();

      expect(root().querySelector('.bb-updates__last-checked')!.textContent).toMatch(/\(.*3.*\)/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('checks from the Check now button', async () => {
    await create();

    byId<HTMLButtonElement>('updates-check')!.click();

    expect(check).toHaveBeenCalled();
  });

  it('disables Check now while checking', async () => {
    checking.set(true);
    await create();

    expect(byId<HTMLButtonElement>('updates-check')!.disabled).toBe(true);
  });

  it('turns the icon and hides the last answer while checking, then shows the new one', async () => {
    result.set({ updateAvailable: false, currentVersion: '2.0.6' } as UpdateCheckResponse);
    await create();
    const button = byId('updates-check')!;
    expect(byId('updates-up-to-date')).not.toBeNull();
    expect(button.querySelector('.fa-spin')).toBeNull();

    checking.set(true);
    fixture.detectChanges();
    expect(byId('updates-up-to-date')).toBeNull();
    expect(button.querySelector('.fa-spin')).not.toBeNull();
    expect(button.textContent).toContain('pages.settings.tab.updates.button.checking');

    checking.set(false);
    fixture.detectChanges();
    expect(byId('updates-up-to-date')).not.toBeNull();
    expect(button.querySelector('.fa-spin')).toBeNull();
  });

  it('keeps showing a running download when a check starts next to it', async () => {
    status.set('downloading');
    checking.set(true);
    await create();

    expect(byId('updates-downloading')).not.toBeNull();
  });

  it.each(['checking', 'downloading', 'downloaded'] as const)(
    'disables Check now while the updater is %s',
    async (value) => {
      status.set(value);
      await create();

      expect(byId<HTMLButtonElement>('updates-check')!.disabled).toBe(true);
    },
  );

  it('shows nothing in the result card before the first check', async () => {
    await create();

    for (const id of ['error', 'up-to-date', 'skipped', 'available', 'downloading']) {
      expect(byId(`updates-${id}`)).toBeNull();
    }
  });

  it('shows up to date', async () => {
    result.set({ updateAvailable: false, currentVersion: '2.0.6' });
    await create();

    expect(byId('updates-up-to-date')).not.toBeNull();
    expect(byId('updates-available')).toBeNull();
  });

  it('shows the error inline with a retry', async () => {
    error.set('rate limit');
    await create();

    expect(byId('updates-error')!.textContent).toContain('rate limit');
    expect(byId('updates-error')!.textContent).toContain('result.error-title');
    byId<HTMLButtonElement>('updates-retry')!.click();
    expect(check).toHaveBeenCalled();
  });

  it.each([
    [1, false],
    [2, false],
    [3, false],
    [5, true],
  ])('with %i releases shows the earlier-versions row: %s', async (count, earlier) => {
    result.set(found(many(count)));
    await create();

    expect(byId('updates-earlier') !== null).toBe(earlier);
    expect(allById('updates-release')).toHaveLength(Math.min(3, count));
  });

  it('renders an empty release list as up to date', async () => {
    result.set({ updateAvailable: false, currentVersion: '2.0.6', releases: [] });
    await create();

    expect(byId('updates-up-to-date')).not.toBeNull();
  });

  it('reveals the earlier versions', async () => {
    result.set(found(many(5)));
    await create();

    byId<HTMLButtonElement>('updates-earlier')!.click();
    fixture.detectChanges();

    expect(allById('updates-release')).toHaveLength(5);
    expect(byId('updates-earlier')).toBeNull();
  });

  it('renders a release with an empty body', async () => {
    result.set(found([release('2.1.0', null)]));
    await create();

    expect(byId('updates-release')!.textContent).toContain('v2.1.0');
  });

  it('shows every release the same way, the newest without a headline of its own', async () => {
    result.set(found(many(2)));
    await create();

    const heads = allById('updates-release').map((release) =>
      release.querySelector('.bb-updates__release-head'),
    );
    expect(heads[0]!.textContent).toContain('v2.2.0');
    expect(heads[1]!.textContent).toContain('v2.1.0');
    expect(root().querySelector('.bb-updates__hero')).toBeNull();
    expect(root().textContent).not.toContain('pages.settings.tab.updates.result.behind');
    expect(root().textContent).not.toContain('pages.settings.tab.updates.result.changes');
  });

  it('adds how long ago each release came out to its date', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z'), toFake: ['Date'] });
    try {
      result.set(found(many(1)));
      await create();

      expect(
        byId('updates-release')!.querySelector('.bb-updates__release-date')!.textContent,
      ).toMatch(/\(.*3.*\)/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the What's Changed heading from the notes", async () => {
    result.set(found([release('2.1.0', "## What's Changed\n- faster")]));
    await create();

    expect(byId('updates-release')!.textContent).toContain('faster');
    expect(byId('updates-release')!.textContent).not.toContain("What's Changed");
  });

  it('offers Update now for a self-updating build', async () => {
    result.set(found(many(1)));
    await create();

    byId<HTMLButtonElement>('updates-update-now')!.click();

    expect(updateNow).toHaveBeenCalled();
  });

  it('lists the downloads for a portable build', async () => {
    capability.set({ mode: 'download', installKind: 'portable' });
    const latest = release('2.1.0');
    latest.assets = ['setup.exe', 'win.zip', 'linux.AppImage'].map((name, id) => ({
      id,
      name,
      size: 1000,
      browser_download_url: `https://example.test/${name}`,
    }));
    result.set(found([latest]));
    await create();

    const assets = allById('updates-asset') as HTMLButtonElement[];
    expect(assets).toHaveLength(2);
    assets[0].click();
    expect(openExternalUrl).toHaveBeenCalledWith('https://example.test/setup.exe');
    expect(byId('updates-update-now')).toBeNull();
  });

  it('points a self-updating build to the release page when the update is blocked', async () => {
    result.set(found(many(2)));
    await create();

    expect(root().textContent).toContain('pages.settings.tab.updates.code-signing-notice.win32');
    byId<HTMLButtonElement>('updates-release-page')!.click();
    expect(openExternalUrl).toHaveBeenCalledWith('https://example.test/releases/v2.2.0');
  });

  it('gives a download build the short code-signing notice, without the release page', async () => {
    capability.set({ mode: 'download', installKind: 'portable' });
    result.set(found(many(1)));
    await create();

    expect(root().textContent).toContain('pages.settings.tab.updates.code-signing-notice.download');
    expect(root().textContent).not.toContain('code-signing-notice.win32');
    expect(byId('updates-release-page')).toBeNull();
  });

  it('says on a phone that Android installs the update', async () => {
    platform = 'android';
    capability.set({ mode: 'self', installKind: 'apk' });
    result.set(found(many(1)));
    await create();

    expect(root().textContent).toContain('pages.settings.tab.updates.android-notice');
    expect(root().textContent).not.toContain('code-signing-notice');
    byId<HTMLButtonElement>('updates-update-now')!.click();
    expect(updateNow).toHaveBeenCalledOnce();

    status.set('downloading');
    fixture.detectChanges();
    expect(root().textContent).toContain('pages.settings.tab.updates.result.confirm-note');
    expect(root().textContent).not.toContain('restart-note');
  });

  it('says that a development build does not update itself', async () => {
    capability.set({ mode: 'none', installKind: 'development' });
    result.set(found(many(1)));
    await create();

    expect(root().textContent).toContain('pages.settings.tab.updates.result.development-text');
    expect(root().textContent).not.toContain('none-text');
  });

  it('only offers to skip where the build is updated elsewhere', async () => {
    capability.set({ mode: 'none', installKind: 'snap' });
    result.set(found(many(1)));
    await create();

    expect(root().textContent).toContain('pages.settings.tab.updates.result.none-text');
    expect(byId('updates-update-now')).toBeNull();
    expect(allById('updates-asset')).toHaveLength(0);
    expect(byId('updates-skip')).not.toBeNull();
  });

  it('skips the latest version', async () => {
    result.set(found(many(1)));
    await create();

    byId<HTMLButtonElement>('updates-skip')!.click();

    expect(skipLatest).toHaveBeenCalled();
  });

  it('still offers the action for a skipped version, without Skip', async () => {
    latestSkipped.set(true);
    result.set(found(many(1)));
    await create();

    expect(byId('updates-skipped')).not.toBeNull();
    expect(byId('updates-available')).toBeNull();
    expect(byId('updates-update-now')).not.toBeNull();
    expect(byId('updates-skip')).toBeNull();
  });

  it('shows the download progress and cancels', async () => {
    result.set(found(many(1)));
    status.set('downloading');
    progress.set(45.6);
    await create();

    expect(byId('updates-downloading')!.textContent).toContain('46%');
    byId<HTMLButtonElement>('updates-cancel')!.click();
    expect(cancelDownload).toHaveBeenCalled();
  });

  it('cannot cancel once the download is done', async () => {
    result.set(found(many(1)));
    status.set('downloaded');
    await create();

    expect(byId('updates-downloading')).not.toBeNull();
    expect(byId('updates-cancel')).toBeNull();
  });

  it('shows an updater error inline', async () => {
    result.set(found(many(1)));
    status.set('error');
    errorMessage.set('boom');
    await create();

    expect(byId('updates-error')!.textContent).toContain('boom');
    expect(byId('updates-error')!.textContent).toContain('result.update-failed-title');
    expect(byId('updates-error')!.textContent).not.toContain('result.error-title');
    expect(byId('updates-available')).toBeNull();
  });
});
