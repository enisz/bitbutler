import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faCircleInfo,
  faEye,
  faPowerOff,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, map, startWith } from 'rxjs';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { FilesizePipe } from '../../../pipes/filesize-pipe';
import { CLIENT_DATA_LIMIT } from '../../../services/client-data.service';
import { ConfirmService } from '../../../services/confirm.service';
import { LabelColorsService } from '../../../services/label-colors.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { ServerDataSyncService } from '../../../services/server-data-sync.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentNotesService } from '../../../services/torrent-notes.service';
import { SettingsTabComponent } from '../settings.interface';

const PANE_URL = /\/settings\/server-data(?:[?#]|$)/;
const TEXT = 'pages.settings.tab.server-data';
/** Room for about two hundred long notes. */
const LOW_SPACE = 64 * 1024;

interface UsageRow {
  id: 'notes' | 'filters' | 'colors' | 'other' | 'free';
  size: number;
  /** How many there are, where that is known. */
  count?: number;
  percent: number;
}

/** Whether the notes, the saved filters and the colors are kept on the current server, and what fits there. */
@Component({
  selector: 'app-server-data',
  imports: [BbSectionCard, BbSwitch, FilesizePipe, FontAwesomeModule, TranslatePipe],
  templateUrl: './server-data.html',
  styleUrl: './server-data.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerData implements SettingsTabComponent {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly sync = inject(ServerDataSyncService);
  private readonly notes = inject(TorrentNotesService);
  private readonly filters = inject(SavedFiltersService);
  private readonly labelColors = inject(LabelColorsService);
  private readonly serverStore = inject(ServerStoreService);
  private readonly confirmService = inject(ConfirmService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  protected readonly icons = { faCircleInfo, faEye, faTriangleExclamation };
  protected readonly limit = CLIENT_DATA_LIMIT;

  protected readonly kind = computed(() => this.sync.state()?.kind ?? null);
  protected readonly busy = signal(false);
  protected readonly on = linkedSignal(() => this.kind() === 'shared');
  protected readonly locked = computed(
    () => this.busy() || (this.kind() !== 'local' && this.kind() !== 'shared'),
  );
  protected readonly version = computed(() =>
    this.serverStore.currentServer()?.qb_version?.replace(/^v/, ''),
  );
  protected readonly counts = computed(() => ({
    notes: this.notes.notes().size,
    filters: this.filters.filters().length,
    colors: this.labelColors.count(),
  }));

  protected readonly usage = computed(() => this.sync.state()?.usage ?? null);
  protected readonly rows = computed<UsageRow[]>(() => {
    const usage = this.usage();
    if (!usage) return [];
    const row = (id: UsageRow['id'], count?: number): UsageRow => ({
      id,
      count,
      size: usage[id],
      percent: (usage[id] / CLIENT_DATA_LIMIT) * 100,
    });
    const { notes, filters, colors } = this.counts();
    return [
      row('notes', notes),
      row('filters', filters),
      row('colors', colors),
      row('other'),
      row('free'),
    ];
  });
  protected readonly parts = computed(() => this.rows().filter((r) => r.id !== 'free' && r.size));
  protected readonly low = computed(() => (this.usage()?.free ?? Infinity) < LOW_SPACE);

  // Every settings pane stays mounted: the server is asked again whenever this one is opened.
  private readonly onScreen = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => PANE_URL.test(this.router.url)),
    ),
    { initialValue: false },
  );
  private readonly _opened = effect(() => {
    if (this.onScreen()) untracked(() => void this.sync.reload());
  });

  protected async toggle(on: boolean): Promise<void> {
    // The switch can only be put back once it has been drawn in its new state.
    await new Promise<void>((done) => afterNextRender(done, { injector: this.injector }));
    if (!on && !(await this.confirmOff())) {
      this.on.set(true);
      return;
    }
    this.busy.set(true);
    try {
      await (on ? this.sync.enable() : this.sync.disable());
    } catch (error) {
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant(`${TEXT}.toast.${on ? 'enable' : 'disable'}-failed`),
      );
    } finally {
      this.busy.set(false);
      this.on.set(this.kind() === 'shared');
    }
  }

  private confirmOff(): Promise<boolean> {
    return this.confirmService.confirm(
      `${TEXT}.confirm.title`,
      `${TEXT}.confirm.message`,
      `${TEXT}.confirm.button`,
      undefined,
      undefined,
      faPowerOff,
    );
  }
}
