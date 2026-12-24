import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AppCommand } from '../../models/command.model';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfirmService } from '../../services/confirm.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { QbSettingsStateService } from '../qb-settings/qb-settings-state.service';
import { SettingsShell } from '../settings-shell/settings-shell';
import { SettingsPageStatus } from '../settings-shell/settings-shell.model';
import { GeneralSettingsFormService } from './general-settings-form.service';
import { ServerSettingsFormService } from './server-settings-form.service';
import { SETTINGS_PAGE_BASE_PATH, buildSettingsPageConfig } from './settings-page.config';
import { SettingsStateService } from './settings-state.service';
import { SETTINGS_PANE_IDS } from './settings.interface';

@Component({
  selector: 'app-settings-page',
  imports: [SettingsShell],
  providers: [
    SettingsStateService,
    QbSettingsStateService,
    GeneralSettingsFormService,
    ServerSettingsFormService,
  ],
  templateUrl: './settings-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly stateService = inject(SettingsStateService);
  private readonly qbStateService = inject(QbSettingsStateService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly confirmService = inject(ConfirmService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);

  public readonly serverName = computed(() => this.serverStoreService.currentServer()?.name ?? '');
  public readonly config = buildSettingsPageConfig(() => this.serverName());
  public readonly preferencesStatus = signal<SettingsPageStatus>('loading');
  private loadToken = 0;

  // The pane is the child route's, which changes while this page stays.
  private readonly paneParam = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.snapshot.firstChild?.paramMap.get('pane') ?? null),
    ),
    { initialValue: null },
  );

  public readonly activePaneId = computed(
    () => SETTINGS_PANE_IDS.find((paneId) => paneId === this.paneParam()) ?? null,
  );

  constructor() {
    // An unknown :pane lands on the menu, with the URL corrected to match.
    effect(() => {
      if (this.paneParam() && !this.activePaneId()) {
        void this.router.navigate([SETTINGS_PAGE_BASE_PATH], { replaceUrl: true });
      }
    });

    effect(() => {
      const serverId = this.serverStoreService.currentServerId();
      untracked(() => void this.loadPreferences(serverId));
    });
  }

  public onRetry(): Promise<void> {
    return this.loadPreferences(this.serverStoreService.currentServerId());
  }

  public async onRestoreDefaults(paneId: string): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      'pages.settings.restore-confirm.title',
      'pages.settings.restore-confirm.message',
      'pages.settings.nav.restore-defaults',
    );
    if (confirmed) this.stateService.restorePaneDefaults(paneId);
  }

  public onAction(command: AppCommand): void {
    this.commandBusService.emit(command);
  }

  public onClosePane(): void {
    void this.router.navigate([SETTINGS_PAGE_BASE_PATH]);
  }

  public onBack(): void {
    void this.router.navigate(['/pages/torrent-list']);
  }

  // The qBittorrent panes read the preferences when they are built, so they are only built
  // while the status is ready.
  private async loadPreferences(serverId: string | null): Promise<void> {
    const token = ++this.loadToken;
    this.preferencesStatus.set('loading');
    if (!serverId) {
      this.preferencesStatus.set('error');
      return;
    }

    try {
      const preferences = await this.qbService.app.preferences(serverId);
      if (token !== this.loadToken) return;
      this.qbStateService.setPreferences(preferences);
      this.preferencesStatus.set('ready');
    } catch {
      if (token === this.loadToken) this.preferencesStatus.set('error');
    }
  }
}
