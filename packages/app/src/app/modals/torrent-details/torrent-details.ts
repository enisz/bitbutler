import { Clipboard } from '@angular/cdk/clipboard';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  Type,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faAsterisk, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { filter } from 'rxjs';
import { BbActionBar } from '../../components/bb-action-bar/bb-action-bar';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { variantForTorrentState } from '../../components/bb-progress/torrent-state-variant';
import { BbSpinner } from '../../components/bb-spinner/bb-spinner';
import { AutofocusDirective } from '../../directives/autofocus';
import { BbTooltip } from '../../directives/bb-tooltip';
import { AppCommand, TorrentCommand } from '../../models/command.model';
import { GuardableModal } from '../../models/guardable-modal.interface';
import { Torrent } from '../../models/torrent.model';
import { FilesizePipe } from '../../pipes/filesize-pipe';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfirmService } from '../../services/confirm.service';
import { ModalGuardService } from '../../services/modal-guard.service';
import { PlatformService } from '../../services/platform.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { TorrentDetailsActionsService } from './torrent-details-actions.service';
import { TorrentDetailsContext, TorrentDetailsDataService } from './torrent-details-data.service';
import {
  buildDetailsFooterGroups,
  toDesktopActions,
  toPhoneActions,
} from './torrent-details-footer.model';
import { Tab, TorrentDetailTabComponent, TorrentDetailTabId } from './torrent-details.interface';

@Component({
  selector: 'app-torrent-details',
  standalone: true,
  imports: [
    CommonModule,
    BbSpinner,
    NgComponentOutlet,
    AutofocusDirective,
    BbTooltip,
    TranslatePipe,
    FontAwesomeModule,
    BbBtnContent,
    BbActionBar,
    FilesizePipe,
    TimeagoPipe,
  ],
  providers: [ModalGuardService, TorrentDetailsDataService, TorrentDetailsActionsService],
  templateUrl: './torrent-details.html',
  styleUrl: './torrent-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentDetails implements OnInit, GuardableModal {
  readonly hash = input<string | null>(null);
  readonly tabToOpen = input<TorrentDetailTabId>('general');
  readonly context = input<TorrentDetailsContext>({});

  public readonly activeModal = inject(NgbActiveModal);
  public readonly guardService = inject(ModalGuardService);
  public readonly dataService = inject(TorrentDetailsDataService);
  public readonly actionsService = inject(TorrentDetailsActionsService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly confirmService = inject(ConfirmService);
  private readonly clipboard = inject(Clipboard);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public readonly icon = {
    faAsterisk,
    faXmark,
  };

  private readonly platform = inject(PlatformService);
  public readonly isPhone = this.platform.isPhone;
  private readonly tabLinks = viewChildren<ElementRef<HTMLElement>>('tabLink');
  public readonly activeTabId = this.dataService.activeTabId;

  public readonly footerActions = computed(() => {
    const groups = buildDetailsFooterGroups(
      this.actionsService,
      !!this.dataService.localPath(),
      this.dataService.singleFile(),
      this.platform.can('localFileSystem'),
    );
    const onDelete = () => this.actionsService.deleteTorrent();
    return this.isPhone() ? toPhoneActions(groups, onDelete) : toDesktopActions(groups, onDelete);
  });
  public loadedComponents = signal<Map<TorrentDetailTabId, Type<TorrentDetailTabComponent>>>(
    new Map(),
  );

  public torrent = computed<Torrent | null>(() => {
    if (!this.hash()) return null;
    return this.torrentStoreService.torrentsMap().get(this.hash()!) as Torrent;
  });

  public readonly stateVariant = computed(() => {
    const state = this.torrent()?.state;
    return state ? variantForTorrentState(state) : 'secondary';
  });

  public tabs: Tab[] = [
    {
      id: 'general',
      label: 'General',
      loadComponent: () => import('./general/general').then((m) => m.General),
    },
    {
      id: 'trackers',
      label: 'Trackers',
      loadComponent: () => import('./trackers/trackers').then((m) => m.Trackers),
    },
    {
      id: 'peers',
      label: 'Peers',
      loadComponent: () => import('./peers/peers').then((m) => m.Peers),
    },
    {
      id: 'content',
      label: 'Content',
      loadComponent: () => import('./content/content').then((m) => m.Content),
    },
  ];

  constructor() {
    // The tab strip scrolls sideways when it does not fit; keep the active tab visible.
    afterRenderEffect(() => {
      const index = this.tabs.findIndex((tab) => tab.id === this.activeTabId());
      this.tabLinks()[index]?.nativeElement.scrollIntoView?.({
        inline: 'nearest',
        block: 'nearest',
      });
    });

    this.commandBusService.commands$
      .pipe(
        filter(
          (command: AppCommand): command is { type: 'TORRENT_DELETED'; hash: string } =>
            command.type === 'TORRENT_DELETED',
        ),
        filter(
          (command: TorrentCommand) =>
            command.type === 'TORRENT_DELETED' && command.hash === this.hash(),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.dataService.stopAll();
        this.activeModal.close();
      });
  }

  public async ngOnInit(): Promise<void> {
    this.dataService.init(this.hash() ?? '', this.context());
    this.dataService.selectTab(this.tabToOpen());

    const results = await Promise.all(
      this.tabs.map((t) => t.loadComponent().then((c) => [t.id, c] as const)),
    );
    this.loadedComponents.set(
      new Map(results) as Map<TorrentDetailTabId, Type<TorrentDetailTabComponent>>,
    );
  }

  public selectTab(tabId: TorrentDetailTabId): void {
    this.dataService.selectTab(tabId);
  }

  public copyHash(): void {
    const hash = this.torrent()?.hash;
    if (!hash) return;

    const field = this.translateService.instant('components.modals.torrent-details.hash');
    this.toastService.info(
      this.translateService.instant(
        'components.modals.torrent-details.general.toast.copied-to-clipboard',
        { field },
      ),
    );
    this.clipboard.copy(hash);
  }

  public async canDeactivate(): Promise<boolean> {
    if (!this.guardService.isDirty()) return true;

    const confirmed = await this.confirmService.confirm(
      'components.modals.guard.unsaved-title',
      'components.modals.guard.unsaved-message',
      'components.modals.guard.btn-leave',
      'components.modals.guard.btn-stay',
    );

    if (confirmed) this.guardService.isDirty.set(false);

    return confirmed;
  }
}
