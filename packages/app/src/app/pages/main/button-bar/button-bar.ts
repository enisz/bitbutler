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
  effect,
  inject,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faArrowsDownToLine,
  faArrowsUpToLine,
  faGear,
  faPause,
  faPlay,
  faPlayCircle,
  faPlus,
  faSearch,
  faStopCircle,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, filter } from 'rxjs';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { DropdownBack } from '../../../directives/dropdown-back';
import { AddTorrentMode } from '../../../models/add-torrent.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService } from '../../../services/filter.service';
import { PlatformService } from '../../../services/platform.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { fitToViewport } from '../../../utils/dropdown-popper';
import { addTorrentEntries } from '../add-torrent-entries';
import { ToolbarAction, ToolbarEntry } from './button-bar.menu';

@Component({
  selector: 'app-button-bar',
  standalone: true,
  imports: [
    NgbDropdownModule,
    DropdownBack,
    CommonModule,
    FontAwesomeModule,
    ReactiveFormsModule,
    BbTooltip,
    TranslatePipe,
  ],
  templateUrl: './button-bar.html',
  styleUrl: './button-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonBar implements OnInit {
  private readonly selectionStore = inject(SelectionStoreService);
  private readonly filterService = inject(FilterService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly torrentStoreService = inject(TorrentStoreService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(NgbModal);

  private readonly addEntries = addTorrentEntries(inject(PlatformService).can('localFileSystem'));
  protected readonly fitToViewport = fitToViewport;

  private shiftKey = false;

  @ViewChild('searchInput', { read: ElementRef })
  private searchInputRef?: ElementRef<HTMLInputElement>;

  public compact = false;
  public icons = { faSearch, faXmark };
  public readonly selected = this.selectionStore.selected;
  public readonly hasSelection = computed(() => this.selected().length > 0);
  public searchForm: FormGroup = new FormGroup({
    search: new FormControl(''),
  });

  // The field follows the search when it changes elsewhere ("Clear all filters" in the sidebar,
  // for one). What is being typed stays as long as it is the same search, trailing space included.
  private readonly followSearch = effect(() => {
    const search = this.filterService.external().search;
    untracked(() => {
      const control = this.searchForm.get('search');
      if (((control?.value as string | null) ?? '').trim() !== search) {
        control?.setValue(search, { emitEvent: false });
      }
    });
  });

  readonly entries = computed<ToolbarEntry[]>(() => {
    return [
      {
        kind: 'action',
        id: 'new.addTorrent',
        label: 'pages.main.button-bar.button.add',
        icon: faPlus,
        variant: 'primary',
        menu: this.addEntries,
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
      { kind: 'divider', group: 'queue' },
      {
        kind: 'action',
        id: 'queue.moveTop',
        label: 'pages.main.button-bar.button.top',
        icon: faArrowsUpToLine,
        variant: 'info',
        disabled: !this.hasSelection(),
        group: 'queue',
      },
      {
        kind: 'action',
        id: 'queue.moveUp',
        label: 'pages.main.button-bar.button.up',
        icon: faArrowUp,
        variant: 'info',
        disabled: !this.hasSelection(),
        group: 'queue',
      },
      {
        kind: 'action',
        id: 'queue.moveDown',
        label: 'pages.main.button-bar.button.down',
        icon: faArrowDown,
        variant: 'info',
        disabled: !this.hasSelection(),
        group: 'queue',
      },
      {
        kind: 'action',
        id: 'queue.moveBottom',
        label: 'pages.main.button-bar.button.bottom',
        icon: faArrowsDownToLine,
        variant: 'info',
        disabled: !this.hasSelection(),
        group: 'queue',
      },
    ];
  });

  /** Outside the action group, which clips what does not fit: Settings must stay reachable. */
  readonly settingsEntry: ToolbarAction = {
    kind: 'action',
    id: 'settings.open',
    label: 'pages.main.button-bar.button.settings',
    icon: faGear,
    variant: 'default',
  };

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
        // Compared with the search in effect, not the last typed text: the search can change
        // elsewhere, and the same text typed again afterwards must search again.
        filter((search: string) => (search ?? '').trim() !== this.filterService.external().search),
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
      case 'settings.open':
        this.commandBusService.emit({ type: 'UI_OPEN_SETTINGS' });
        break;
      case 'new.addTorrent':
        this.add('file');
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

  public add(mode: AddTorrentMode): void {
    this.commandBusService.emit({ type: 'UI_ADD_TORRENT', mode });
  }

  public trackBy(_i: number, e: ToolbarEntry): string {
    if (e.kind === 'action') return `a:${e.id}`;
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
