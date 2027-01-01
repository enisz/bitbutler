import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { faDice } from '@fortawesome/free-solid-svg-icons';
import { NgSelectModule } from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbLimit } from '../../../components/form-controls/bb-limit/bb-limit';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbDigits } from '../../../directives/bb-digits';
import { BbOptionText } from '../../../directives/bb-option-text';
import { QbAppPreferences } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { injectPaneOnScreen } from '../../settings/pane-on-screen';
import { createPreferencesAutoSave } from '../preferences-auto-save';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbSettingsTabComponent } from '../qb-settings.interface';

const STATUSES = ['connected', 'firewalled', 'disconnected'] as const;
type ConnectionStatus = (typeof STATUSES)[number];

const STATUS_INTERVAL_MS = 10_000;
const MAX_PORT = 65535;
/** The ports that no service has reserved. */
const FIRST_FREE_PORT = 49152;

const onBlur = { nonNullable: true as const, updateOn: 'blur' as const };
const flag = () => new FormControl<boolean>(false, { nonNullable: true });
const limit = () => new FormControl<number>(-1, { nonNullable: true });
const port = (min: number) =>
  new FormControl<number>(min, {
    ...onBlur,
    validators: [
      Validators.required,
      Validators.min(min),
      Validators.max(MAX_PORT),
      Validators.pattern(/^\d+$/),
    ],
  });

/** How the server reaches other peers, and how they reach it. */
@Component({
  selector: 'app-qb-settings-connection',
  imports: [
    BbBtnContent,
    BbDigits,
    BbLimit,
    BbOptionText,
    BbSectionCard,
    BbSwitch,
    NgSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './connection.html',
  styleUrl: './connection.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Connection implements QbSettingsTabComponent, OnInit {
  private readonly stateService = inject(QbSettingsStateService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly qbService = inject(QbService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly onScreen = injectPaneOnScreen('connection');

  protected readonly icons = { faDice };
  // qBittorrent's numbers: both, TCP only, μTP only.
  protected readonly protocols = [0, 1, 2];
  protected readonly proxyTypes = ['None', 'SOCKS5', 'SOCKS4', 'HTTP'];

  public readonly form = new FormGroup({
    listen_port: port(0),
    upnp: flag(),
    bittorrent_protocol: new FormControl<number>(0, { nonNullable: true }),
    max_connec: limit(),
    max_connec_per_torrent: limit(),
    max_uploads: limit(),
    max_uploads_per_torrent: limit(),
    proxy_type: new FormControl<string | number>('None', { nonNullable: true }),
    proxy_ip: new FormControl<string>('', {
      ...onBlur,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    proxy_port: port(1),
    proxy_auth_enabled: flag(),
    proxy_username: new FormControl<string>('', onBlur),
    proxy_password: new FormControl<string>('', onBlur),
    proxy_hostname_lookup: flag(),
    proxy_bittorrent: flag(),
    proxy_peer_connections: flag(),
    proxy_rss: flag(),
    proxy_misc: flag(),
  });
  protected readonly value = signal(this.form.getRawValue());
  protected readonly proxyIncomplete = computed(() => {
    const { proxy_type, proxy_ip } = this.value();
    return proxy_type !== 'None' && !proxy_ip.trim();
  });

  // Before 4.6 the type is a number that also holds the authentication.
  protected readonly hasProxy = computed(
    () => typeof this.stateService.preferences()?.proxy_type === 'string',
  );

  /** What the server says about its port; null until it has answered. */
  protected readonly status = signal<ConnectionStatus | null>(null);

  // A proxy without an address would stop the traffic, so the type waits for it.
  private readonly autoSave = createPreferencesAutoSave(
    this.form,
    (raw) => ({ ...raw, proxy_ip: raw.proxy_ip?.trim() }),
    [['proxy_type', 'proxy_ip', 'proxy_port']],
  );

  private readonly listenPort = computed(() => this.stateService.preferences()?.listen_port);
  private readonly _followStatus = effect((onCleanup) => {
    const serverId = this.serverStore.signedIn() ? this.serverStore.currentServerId() : null;
    // Asked again at once after the port has been changed.
    this.listenPort();
    if (!serverId || !this.onScreen()) return;

    let current = true;
    const ask = async () => {
      const answer = await this.qbService.transfer.connectionStatus(serverId).catch(() => null);
      if (current) this.status.set(STATUSES.find((status) => status === answer) ?? null);
    };
    untracked(() => void ask());
    const timer = setInterval(() => void ask(), STATUS_INTERVAL_MS);
    onCleanup(() => {
      current = false;
      clearInterval(timer);
    });
  });

  public ngOnInit(): void {
    const prefs = this.stateService.preferences();
    if (prefs) this.form.patchValue(prefs, { emitEvent: false });
    this.follow();
    // What was just loaded is the saved state.
    this.autoSave.reset();

    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.value.set(this.form.getRawValue()));
    this.form.controls.proxy_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.follow());
  }

  /** What this version of qBittorrent does not know is not shown. */
  protected has(key: keyof QbAppPreferences): boolean {
    return key in (this.stateService.preferences() ?? {});
  }

  protected pickRandomPort(): void {
    this.form.controls.listen_port.setValue(
      FIRST_FREE_PORT + Math.floor(Math.random() * (MAX_PORT - FIRST_FREE_PORT + 1)),
    );
  }

  // The address and the port only count while there is a proxy.
  private follow(): void {
    const { proxy_type, proxy_ip, proxy_port } = this.form.controls;
    for (const control of [proxy_ip, proxy_port]) {
      if (proxy_type.value === 'None') control.disable({ emitEvent: false });
      else control.enable({ emitEvent: false });
    }
    this.value.set(this.form.getRawValue());
  }
}
