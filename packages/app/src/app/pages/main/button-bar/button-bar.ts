import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faAngular } from '@fortawesome/free-brands-svg-icons';
import {
  faArrowDown,
  faArrowUp,
  faArrowsDownToLine,
  faArrowsUpToLine,
  faAtom,
  faChevronDown,
  faFolderTree,
  faGear,
  faPause,
  faPlay,
  faPlayCircle,
  faPlus,
  faSearch,
  faServer,
  faSliders,
  faStopCircle,
  faTags,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService } from '../../../services/filter.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { fitToViewport } from '../../../utils/dropdown-popper';
import { ToolbarEntry } from './button-bar.menu';

@Component({
  selector: 'app-button-bar',
  standalone: true,
  imports: [
    CommonModule,
    FontAwesomeModule,
    ReactiveFormsModule,
    NgbDropdownModule,
    BbTooltip,
    TranslatePipe,
  ],
  templateUrl: './button-bar.html',
  styleUrl: './button-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonBar implements OnInit {
  protected readonly fitToViewport = fitToViewport;
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly filterService = inject(FilterService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(NgbModal);

  private shiftKey = false;

  @ViewChild('searchInput', { read: ElementRef })
  private searchInputRef?: ElementRef<HTMLInputElement>;

  public compact = false;
  public icons = { faChevronDown, faSearch, faXmark };
  public readonly selected = this.selectionStore.selected;
  public readonly hasSelection = computed(() => this.selected().length > 0);
  public searchForm: FormGroup = new FormGroup({
    search: new FormControl(''),
  });

  readonly entries = computed<ToolbarEntry[]>(() => {
    return [
      {
        kind: 'action',
        id: 'new.addTorrent',
        label: 'pages.main.button-bar.button.add',
        icon: faPlus,
        variant: 'primary',
      },
      { kind: 'divider' },
      {
        kind: 'action',
        id: 'delete.deleteTorrent',
        label: 'general.button.delete',
        icon: faTrashCan,
        variant: 'danger',
        disabled: !this.hasSelection(),
      },
      { kind: 'divider' },
      {
        kind: 'action',
        id: 'control.resume',
        label: 'pages.main.button-bar.button.start',
        icon: faPlay,
        variant: 'success',
        disabled: !this.hasSelection(),
      },
      {
        kind: 'action',
        id: 'control.pause',
        label: 'pages.main.button-bar.button.stop',
        icon: faPause,
        variant: 'warning',
        disabled: !this.hasSelection(),
      },
      {
        kind: 'action',
        id: 'control.resumeAll',
        label: 'pages.main.button-bar.button.start-all',
        icon: faPlayCircle,
        variant: 'success',
        disabled: this.torrentStoreService.totalCount() === 0,
      },
      {
        kind: 'action',
        id: 'control.pauseAll',
        label: 'pages.main.button-bar.button.stop-all',
        icon: faStopCircle,
        variant: 'warning',
        disabled: this.torrentStoreService.totalCount() === 0,
      },
      { kind: 'divider' },
      {
        kind: 'action',
        id: 'queue.moveTop',
        label: 'pages.main.button-bar.button.top',
        icon: faArrowsUpToLine,
        variant: 'info',
        disabled: !this.hasSelection(),
      },
      {
        kind: 'action',
        id: 'queue.moveUp',
        label: 'pages.main.button-bar.button.up',
        icon: faArrowUp,
        variant: 'info',
        disabled: !this.hasSelection(),
      },
      {
        kind: 'action',
        id: 'queue.moveDown',
        label: 'pages.main.button-bar.button.down',
        icon: faArrowDown,
        variant: 'info',
        disabled: !this.hasSelection(),
      },
      {
        kind: 'action',
        id: 'queue.moveBottom',
        label: 'pages.main.button-bar.button.bottom',
        icon: faArrowsDownToLine,
        variant: 'info',
        disabled: !this.hasSelection(),
      },
    ];
  });

  readonly toolGroups = computed<ToolbarEntry[]>(() => {
    return [
      {
        kind: 'group',
        id: 'settings',
        label: 'pages.main.button-bar.button.settings-group',
        icon: faGear,
        variant: 'default',
        items: [
          {
            kind: 'action',
            id: 'settings.open',
            label: 'pages.main.button-bar.button.settings',
            icon: faAngular,
            variant: 'default',
          },
          {
            kind: 'action',
            id: 'qb-settings.open',
            label: 'pages.main.button-bar.button.qb-settings',
            icon: faAtom,
            variant: 'default',
          },
        ],
      },
      { kind: 'divider' },
      {
        kind: 'group',
        id: 'manage',
        label: 'general.button.manage',
        icon: faSliders,
        variant: 'default',
        items: [
          {
            kind: 'action',
            id: 'manage.servers',
            label: 'pages.main.button-bar.button.manage-servers',
            icon: faServer,
            variant: 'default',
          },
          {
            kind: 'action',
            id: 'manage.tags',
            label: 'pages.main.button-bar.button.manage-tags',
            icon: faTags,
            variant: 'default',
          },
          {
            kind: 'action',
            id: 'manage.categories',
            label: 'pages.main.button-bar.button.manage-categories',
            icon: faFolderTree,
            variant: 'default',
          },
        ],
      },
    ];
  });

  @HostListener('window:keyup', ['$event'])
  public onWindowKeyUp(event: KeyboardEvent): void {
    this.shiftKey = event.shiftKey;
  }

  @HostListener('window:keydown', ['$event'])
  public onWindowKeyDown(event: KeyboardEvent): void {
    if (this.modalService.hasOpenModals()) return;

    const { ctrlKey, key, shiftKey } = event;
    this.shiftKey = shiftKey;

    if (ctrlKey && (key === 'k' || key === 'K')) {
      event.preventDefault();
      event.stopPropagation();
      this.focusSearch();
      return;
    }

    if (key === 'Escape') {
      if (this.isSearchFocused()) {
        event.preventDefault();
        event.stopPropagation();
        this.clearSearchField();
        this.focusSearch();
      }
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    this.updateCompact();
  }

  public ngOnInit(): void {
    this.updateCompact();

    this.searchForm
      .get('search')
      ?.valueChanges.pipe(
        debounceTime(500),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((search: string) => this.filterService.setSearch(search ?? ''));
  }

  public onClick(id: string) {
    switch (id) {
      case 'delete.deleteTorrent':
        this.commandBusService.emit({
          type: 'UI_TORRENT_DELETE_REQUEST',
          defaultRemoveFiles: this.shiftKey,
        });
        break;
      case 'control.resume':
        this.commandBusService.emit({ type: 'TORRENT_RESUME' });
        break;
      case 'control.pause':
        this.commandBusService.emit({ type: 'TORRENT_PAUSE' });
        break;
      case 'control.resumeAll':
        this.commandBusService.emit({ type: 'TORRENT_RESUME_ALL' });
        break;
      case 'control.pauseAll':
        this.commandBusService.emit({ type: 'TORRENT_PAUSE_ALL' });
        break;
      case 'qb-settings.open':
        this.commandBusService.emit({ type: 'UI_OPEN_QB_SETTINGS' });
        break;
      case 'settings.open':
        this.commandBusService.emit({ type: 'UI_OPEN_SETTINGS' });
        break;
      case 'manage.servers':
        this.commandBusService.emit({ type: 'UI_MANAGE_SERVERS' });
        break;
      case 'manage.tags':
        this.commandBusService.emit({ type: 'UI_MANAGE_TAGS' });
        break;
      case 'manage.categories':
        this.commandBusService.emit({ type: 'UI_MANAGE_CATEGORIES' });
        break;
      case 'new.addTorrent':
        this.commandBusService.emit({ type: 'UI_ADD_TORRENT' });
        break;
      case 'queue.moveTop':
        this.commandBusService.emit({ type: 'QUEUE_MOVE_TOP' });
        break;
      case 'queue.moveUp':
        this.commandBusService.emit({ type: 'QUEUE_MOVE_UP' });
        break;
      case 'queue.moveDown':
        this.commandBusService.emit({ type: 'QUEUE_MOVE_DOWN' });
        break;
      case 'queue.moveBottom':
        this.commandBusService.emit({ type: 'QUEUE_MOVE_BOTTOM' });
        break;
      default:
        throw new Error(`OnClick action '${id}' not defined`);
    }
  }

  public trackBy(_i: number, e: ToolbarEntry): string {
    if (e.kind === 'action') return `a:${e.id}`;
    if (e.kind === 'group') return `g:${e.id}`;
    return `d:${_i}`;
  }

  public clearSearchField(): void {
    this.searchForm.get('search')?.patchValue('', { emitEvent: true });
    this.filterService.clearSearch();
  }

  private updateCompact(): void {
    this.compact = window.matchMedia('(max-width: 1920px)').matches;
  }

  private focusSearch(): void {
    const el = this.searchInputRef?.nativeElement;
    if (!el) return;
    el.focus();
    el.select();
  }

  private isSearchFocused(): boolean {
    const el = this.searchInputRef?.nativeElement;
    return !!el && document.activeElement === el;
  }
}
