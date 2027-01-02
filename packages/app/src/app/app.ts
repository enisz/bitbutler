import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { NgbModalConfig, NgbTooltipConfig } from '@ng-bootstrap/ng-bootstrap';
import { NgSelectConfig } from '@ng-select/ng-select';
import { LangChangeEvent, TranslateService } from '@ngx-translate/core';
import { TimeagoIntl } from 'ngx-timeago';
import { strings as usStrings } from 'ngx-timeago/language-strings/en.js';
import { strings as huStrings } from 'ngx-timeago/language-strings/hu.js';
import { filter, from } from 'rxjs';
import { BbDropOverlay } from './components/bb-drop-overlay/bb-drop-overlay';
import { GeneralSettings } from './models/general-settings.model';
import { BackService } from './services/back.service';
import { CategoryCommandHandlerService } from './services/category-command-handler.service';
import { CommandBusService } from './services/command-bus.service';
import { ConfigurationService } from './services/configuration.service';
import { DuplicateTorrentNoticeService } from './services/duplicate-torrent-notice.service';
import { ElectronService } from './services/electron.service';
import { GeneralSettingsService } from './services/general-settings.service';
import { MenuBarCommandHandlerService } from './services/menu-bar-command-handler.service';
import { OpenFilesService, PendingAddTorrent } from './services/open-files.service';
import { PlatformService } from './services/platform.service';
import { ServerCommandHandlerService } from './services/server-command-handler.service';
import { ServerDataSyncService } from './services/server-data-sync.service';
import { TagCommandHandlerService } from './services/tag-command-handler.service';
import { ToastService } from './services/toast.service';
import { TorrentAddQueueService } from './services/torrent-add-queue.service';
import { TorrentCommandHandlerService } from './services/torrent-command-handler.service';
import { TorrentFinishedEvent, TorrentStoreService } from './services/torrent-store.service';
import { TransferLimitCommandHandlerService } from './services/transfer-limit-command-handler.service';
import { UiCommandHandlerService } from './services/ui-command-handler.service';
import { UpdateCommandHandlerService } from './services/update-command-handler.service';
import { activeViewId } from './utils/active-view-id';

@Component({
  selector: 'app-root',
  imports: [BbDropOverlay, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly electronService = inject(ElectronService);
  private readonly modalConfigService = inject(NgbModalConfig);
  private readonly openFilesService = inject(OpenFilesService);
  private readonly duplicateNotice = inject(DuplicateTorrentNoticeService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly uiCommandHandlerService = inject(UiCommandHandlerService);
  private readonly menuBarCommandHandlerService = inject(MenuBarCommandHandlerService);
  private readonly torrentCommandHandlerService = inject(TorrentCommandHandlerService);
  private readonly torrentAddQueueService = inject(TorrentAddQueueService);
  private readonly tooltipConfigService = inject(NgbTooltipConfig);
  private readonly ngSelectConfigService = inject(NgSelectConfig);
  private readonly toastService = inject(ToastService);
  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly transferLimitcommandHandlerService = inject(TransferLimitCommandHandlerService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly serverCommandHandlerService = inject(ServerCommandHandlerService);
  private readonly tagCommandHandlerService = inject(TagCommandHandlerService);
  private readonly categoryCommandHandlerService = inject(CategoryCommandHandlerService);
  private readonly updateCommandHandlerService = inject(UpdateCommandHandlerService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly translateService = inject(TranslateService);
  private readonly timeagoIntl = inject(TimeagoIntl);
  private readonly router = inject(Router);

  public readonly isDev = toSignal(from(this.electronService.isDev()), { initialValue: false });
  protected readonly isDesktop = inject(PlatformService).platform === 'desktop';
  private readonly _devBarEffect = effect(() => {
    document.documentElement.classList.toggle('bb-dev', this.isDev());
  });
  private updateCheckedOnStartup = false;

  // Drafts that have already been checked against the torrent store and routed to the Add
  // Torrent flow. Once routed, a draft is never re-checked - without this, a draft that stays
  // queued while AddTorrent is still finishing up (e.g. post-add renaming/priority calls) would
  // get re-evaluated every time a background maindata poll updates torrentsMap(), and could be
  // misread as "already exists" once the poll picks up the very torrent this draft just added.
  private readonly routedDraftKeys = new Set<string>();

  private draftKey(draft: PendingAddTorrent['draft']): string {
    const hash = draft.torrent?.infoHashV1?.toLowerCase().trim();
    return hash ? `hash:${hash}` : `path:${(draft.originalPath ?? '').trim()}`;
  }

  private readonly _openDraftsEffect = effect(() => {
    const items = this.openFilesService.pendingDrafts();

    if (this.routedDraftKeys.size > 0) {
      const currentKeys = new Set(items.map((item) => this.draftKey(item.draft)));
      for (const key of this.routedDraftKeys) {
        if (!currentKeys.has(key)) this.routedDraftKeys.delete(key);
      }
    }

    if (items.length === 0) return;
    if (!this.torrentStoreService.isPrimed()) return;

    // Also the ones behind the first: the dialog can be open with another torrent for long.
    const torrents = this.torrentStoreService.torrentsMap();
    const duplicates = new Set<PendingAddTorrent>();
    for (const item of items) {
      const { torrent, originalPath } = item.draft;
      const hash = torrent?.infoHashV1?.toLowerCase().trim();
      if (!hash || !torrents.has(hash) || this.routedDraftKeys.has(this.draftKey(item.draft))) {
        continue;
      }
      duplicates.add(item);
      this.duplicateNotice.show(hash, torrent?.name ?? '', torrent);
      void this.duplicateNotice.deleteSourceIfEnabled(originalPath);
    }
    if (duplicates.size > 0) {
      // Runs this effect again with what is left.
      this.openFilesService.pendingDrafts.update((prev) =>
        prev.filter((item) => !duplicates.has(item)),
      );
      return;
    }

    const key = this.draftKey(items[0].draft);
    if (this.routedDraftKeys.has(key)) return;

    this.routedDraftKeys.add(key);
    this.commandBusService.emit({ type: 'UI_ADD_TORRENT' });
  });

  private readonly _openLinksEffect = effect(() => {
    if (this.openFilesService.pendingLinks().length === 0) return;
    if (!this.torrentStoreService.isPrimed()) return;
    this.commandBusService.emit({ type: 'UI_ADD_TORRENT', mode: 'link' });
  });

  constructor() {
    this.modalConfigService.keyboard = true;
    // A click next to a dialog is easily a slip: only its buttons and Esc close it.
    this.modalConfigService.backdrop = 'static';
    this.modalConfigService.centered = true;
    this.modalConfigService.animation = true;
    this.tooltipConfigService.container = 'body';
    this.setNgSelectTranslations();

    this.openFilesService.start();
    inject(BackService).start();
    this.uiCommandHandlerService.start();
    this.menuBarCommandHandlerService.start();
    this.torrentCommandHandlerService.start();
    this.torrentAddQueueService.start();
    inject(ServerDataSyncService).start();
    this.transferLimitcommandHandlerService.start();
    this.serverCommandHandlerService.start();
    this.tagCommandHandlerService.start();
    this.categoryCommandHandlerService.start();
    this.updateCommandHandlerService.start();
    this.configurationService.showImportedToastIfPending();

    this.translateService.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event: LangChangeEvent) => {
        this.setTimeagoLanguage(event.lang);
        this.setNgSelectTranslations();
        // Screen readers pick their voice from the page language. The app calls US English 'us'.
        document.documentElement.lang = event.lang === 'us' ? 'en' : event.lang;
        window.bitbutler.i18n.languageChanged(event.lang);
      });

    this.torrentStoreService.finished$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event: TorrentFinishedEvent) => {
        this.toastService.showText(event.torrent.name, {
          title: this.translateService.instant('app.success.finished-downloading'),
          type: 'success',
          category: 'finished',
        });
      });

    this.generalSettingsService
      .asObservable()
      .pipe(
        filter((settings): settings is GeneralSettings => !!settings),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((generalSettings: GeneralSettings) => {
        if (generalSettings?.behavior.automaticUpdate && !this.updateCheckedOnStartup) {
          this.commandBusService.emit({ type: 'UPDATE_CHECK_FOR_UPDATE', trigger: 'automatic' });
          this.updateCheckedOnStartup = true;
        }

        if (generalSettings?.language.language) {
          if (this.translateService.getCurrentLang() !== generalSettings.language.language) {
            this.translateService.use(generalSettings.language.language);
          }
        }
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        const viewId = activeViewId(event.urlAfterRedirects);
        if (viewId) window.bitbutler.view.setActive(viewId);
      });
  }

  private setNgSelectTranslations(): void {
    this.ngSelectConfigService.addTagText = this.translateService.instant(
      'general.form.ng-select.add-tag',
    );
    this.ngSelectConfigService.clearAllText = this.translateService.instant(
      'general.form.ng-select.clear-all',
    );
    this.ngSelectConfigService.loadingText = this.translateService.instant(
      'general.form.ng-select.loading',
    );
    this.ngSelectConfigService.notFoundText = this.translateService.instant(
      'general.form.ng-select.not-found',
    );
    this.ngSelectConfigService.typeToSearchText = this.translateService.instant(
      'general.form.ng-select.type-to-search',
    );
  }

  private setTimeagoLanguage(lang: string): void {
    switch (lang) {
      case 'us':
        this.timeagoIntl.strings = usStrings;
        break;
      case 'hu':
        this.timeagoIntl.strings = huStrings;
        break;
      case 'en':
      default:
        this.timeagoIntl.strings = usStrings;
        break;
    }

    this.timeagoIntl.changes.next();
  }
}
