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
import { MainViewService } from '../../services/main-view.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { QbSettingsStateService } from '../qb-settings/qb-settings-state.service';
import { SettingsShell } from '../settings-shell/settings-shell';
import { SettingsPageStatus } from '../settings-shell/settings-shell.model';
import { GeneralSettingsFormService } from './general-settings-form.service';
import { ServerSettingsFormService } from './server-settings-form.service';
import { SETTINGS_PAGE_BASE_PATH, buildSettingsPageConfig } from './settings-page.config';
import { SETTINGS_PANE_IDS } from './settings.interface';

@Component({
  selector: 'app-settings-page',
  imports: [SettingsShell],
  providers: [QbSettingsStateService, GeneralSettingsFormService, ServerSettingsFormService],
  templateUrl: './settings-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly qbStateService = inject(QbSettingsStateService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly mainViewService = inject(MainViewService);

  public readonly serverName = computed(() => this.serverStoreService.currentServer()?.name ?? '');
  public readonly signedIn = this.serverStoreService.signedIn;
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
      const serverId = this.signedInSelection();
      untracked(() => void this.loadPreferences(serverId));
    });
  }

  public onRetry(): Promise<void> {
    return this.loadPreferences(this.signedInSelection());
  }

  public onAction(command: AppCommand): void {
    this.commandBusService.emit(command);
  }

  public onClosePane(): void {
    void this.router.navigate([SETTINGS_PAGE_BASE_PATH]);
  }

  public onBack(): void {
    void this.router.navigate(
      this.signedIn() ? [`/pages/${this.mainViewService.last()}`] : ['/login'],
    );
  }

  // The login page selects a server before there is a session, which has nothing to load.
  private signedInSelection(): string | null {
    const serverId = this.serverStoreService.currentServerId();
    return this.signedIn() ? serverId : null;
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
