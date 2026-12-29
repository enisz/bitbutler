import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ServerRecord } from '@bitbutler/shared';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCircleHalfStroke,
  faFileImport,
  faGear,
  faLanguage,
  faPalette,
  faPlug,
  faPlus,
  faServer,
} from '@fortawesome/free-solid-svg-icons';
import { NgLabelTemplateDirective, NgSelectComponent } from '@ng-select/ng-select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { debounceTime, firstValueFrom, fromEvent } from 'rxjs';
import { AppLoader } from '../../components/app-loader/app-loader';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { BbLogo } from '../../components/bb-logo/bb-logo';
import { BbQuickSetting } from '../../components/bb-quick-setting/bb-quick-setting';
import { BbTooltip } from '../../directives/bb-tooltip';
import { LANGUAGE_OPTIONS } from '../../models/general-settings.model';
import { DEFAULT_GENERAL_SETTINGS } from '../../models/general-settings.model';
import { MainView, isMainView } from '../../models/main-view.model';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfigurationService } from '../../services/configuration.service';
import { CredentialPromptService } from '../../services/credential-prompt.service';
import { ElectronService } from '../../services/electron.service';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { LocalNetworkService } from '../../services/local-network.service';
import { ModalLauncherService } from '../../services/modal-launcher.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { THEME_FAMILIES, ThemeFamily, ThemeMode, ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { WindowService } from '../../services/window.service';
import { setModalInput } from '../../utils/modal-input';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    NgClass,
    ReactiveFormsModule,
    BbQuickSetting,
    FontAwesomeModule,
    NgSelectComponent,
    NgLabelTemplateDirective,
    TranslatePipe,
    BbBtnContent,
    BbTooltip,
    BbLogo,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login implements OnInit {
  private readonly themeService = inject(ThemeService);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly localNetwork = inject(LocalNetworkService);
  private readonly router = inject(Router);
  private readonly qbittorrentService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly windowService = inject(WindowService);
  private readonly toastService = inject(ToastService);
  private readonly credentialPromptService = inject(CredentialPromptService);
  private readonly electronService = inject(ElectronService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly translateService = inject(TranslateService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly generalSettingsService = inject(GeneralSettingsService);

  private readonly languageChanged = toSignal(this.translateService.onLangChange);

  public readonly icons = {
    faLanguage,
    faPalette,
    faCircleHalfStroke,
    faFileImport,
    faGear,
    faPlug,
    faPlus,
    faServer,
  };

  public readonly families = THEME_FAMILIES;

  public readonly languages = LANGUAGE_OPTIONS;

  public readonly modes = computed<{ value: ThemeMode; label: string }[]>(() => {
    this.languageChanged();

    return [
      {
        value: 'light',
        label: this.translateService.instant('pages.settings.tab.general.mode.light'),
      },
      {
        value: 'dark',
        label: this.translateService.instant('pages.settings.tab.general.mode.dark'),
      },
      {
        value: 'system',
        label: this.translateService.instant('pages.settings.tab.general.mode.system'),
      },
    ];
  });

  public readonly currentFamily = this.themeService.family;
  public readonly currentMode = this.themeService.mode;

  public readonly currentLang = computed(() => {
    this.languageChanged();
    return this.translateService.getCurrentLang();
  });

  public servers = this.serverStoreService.servers;
  public readonly hasServers = computed(() => this.servers().length > 0);
  public loading = this.serverStoreService.loading;
  public readonly addingServer = signal(false);

  public serverForm: FormGroup = new FormGroup({
    server: new FormControl<string | null>(this.serverStoreService.currentServerId()),
  });

  public version = this.electronService.getBitButlerVersion();

  public trackByFn = (_index: number, item: ServerRecord) => item?.id || _index;

  protected readonly showHero = signal(window.innerWidth >= 768);

  constructor() {
    fromEvent(window, 'resize')
      .pipe(debounceTime(50), takeUntilDestroyed())
      .subscribe(() => this.showHero.set(window.innerWidth >= 768));

    effect(() => {
      const storeId = this.serverStoreService.currentServerId();
      if (this.serverForm.get('server')?.value !== storeId) {
        this.serverForm.get('server')?.patchValue(storeId, { emitEvent: false });
      }
    });
  }

  public async ngOnInit(): Promise<void> {
    // Nobody is signed in here: a torrent opened now waits for the list of the next server.
    this.torrentStore.clear();
    try {
      this.loading.set(true);
      await this.serverStoreService.refresh();

      const servers = this.servers();
      const autoLoginServer = servers.find((s) => s.auto_login);
      const isLogoutRedirect = this.serverStoreService.isAutoLoginSuppressed();

      let serverToSelectId: string | null = this.serverStoreService.currentServerId();

      if (autoLoginServer) {
        serverToSelectId = autoLoginServer.id;
      } else if (!serverToSelectId && servers.length > 0) {
        serverToSelectId = servers[0].id;
      }

      this.serverStoreService.select(serverToSelectId);

      this.serverForm.get('server')?.valueChanges.subscribe((id) => {
        this.serverStoreService.select(id ?? null);
      });

      if (autoLoginServer && !isLogoutRedirect) {
        void this.connect();
      }
    } catch (e) {
      console.error(Login.name, 'Initialization failed', e);
    } finally {
      this.loading.set(false);
    }
  }

  public async connect(): Promise<void> {
    const currentServer = this.serverStoreService.currentServer();
    if (!currentServer) return;

    let runtimeUsername: string | undefined;
    let runtimePassword: string | undefined;

    if (this.credentialPromptService.needsPrompt(currentServer)) {
      try {
        const resolved = await this.credentialPromptService.resolve(currentServer);
        if (resolved === null) return;
        runtimeUsername = resolved.username;
        runtimePassword = resolved.password;
      } catch (error) {
        this.toastService.danger(
          (error as Error).message,
          this.translateService.instant('pages.login.error.connection-failed'),
        );
        return;
      }
    }

    await this.localNetwork.prepare(currentServer.host);

    this.loading.set(true);
    const loadingModalRef = this.modalLauncher.open(AppLoader, {
      kind: 'confirm',
      size: 'sm',
      backdrop: 'static',
      keyboard: false,
    });
    setModalInput(
      loadingModalRef,
      'title',
      this.translateService.instant('pages.login.connecting'),
    );
    setModalInput(
      loadingModalRef,
      'message',
      `${currentServer.protocol}://${currentServer.host}:${currentServer.port}`,
    );

    await this.qbittorrentService.auth
      .login(currentServer.id, runtimeUsername, runtimePassword)
      .then(async (response) => {
        if (!response.loggedIn) return;
        this.serverStoreService.clearAutoLoginSuppression();

        // The main process persisted the server's connection info during login; pick it up.
        try {
          await this.serverStoreService.refresh();
        } catch (e) {
          console.error(Login.name, 'connect', 'server store refresh failed', e);
        }

        await this.windowService.setOpenFilesEnabled(true);
        loadingModalRef.close();
        this.router.navigate([`/pages/${await this.startView()}`]);
      })
      .catch(async (error) => {
        console.error(Login.name, 'connect', error);
        loadingModalRef.close();
        const title = this.translateService.instant('pages.login.error.connection-failed');
        if (await this.localNetwork.reportBlocked(error, title)) return;
        this.toastService.danger(error.message, title);
      })
      .finally(() => this.loading.set(false));
  }

  private async startView(): Promise<MainView> {
    try {
      const { startView } = (await this.generalSettingsService.load()).behavior;
      if (isMainView(startView)) return startView;
    } catch (e) {
      console.error(Login.name, 'startView', e);
    }
    return DEFAULT_GENERAL_SETTINGS.behavior.startView;
  }

  public async openManageServers(): Promise<void> {
    const { ManageServers } = await import('../../modals/manage-servers/manage-servers');
    const ref = this.modalLauncher.open(ManageServers, { kind: 'form', size: 'xl' });
    setModalInput(ref, 'hideConnect', true);
  }

  public async importConfiguration(): Promise<void> {
    await this.configurationService.pickAndImport();
  }

  public async addNewServer(): Promise<void> {
    if (this.addingServer()) return;
    this.addingServer.set(true);
    try {
      const { ServerEditor } = await import('../../modals/server-editor/server-editor');
      const ref = this.modalLauncher.open(ServerEditor, { kind: 'form' });
      const newId: string = await ref.result;
      this.commandBusService.emit({ type: 'SERVER_ADDED', id: newId });
    } catch {
      // dismissed - nothing to do
    } finally {
      this.addingServer.set(false);
    }
  }

  public openSettings(): void {
    this.commandBusService.emit({ type: 'UI_OPEN_SETTINGS' });
  }

  public canConnect = () => !this.loading() && this.servers().length > 0;
  public goToRelease = () => this.electronService.goToRelease();

  public setFamily(family: ThemeFamily): void {
    this.themeService.setFamily(family);
  }

  public setMode(mode: ThemeMode): void {
    this.themeService.setMode(mode);
  }

  public async setLanguage(lang: string): Promise<void> {
    if (this.translateService.getCurrentLang() === lang) return;

    const settings = await this.generalSettingsService.load();
    settings.language.language = lang;
    await this.generalSettingsService.save(settings);
    await firstValueFrom(this.translateService.use(lang));
  }
}
