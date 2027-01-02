import { Clipboard } from '@angular/cdk/clipboard';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FontAwesomeModule, IconDefinition } from '@fortawesome/angular-fontawesome';
import {
  faArrowDown,
  faArrowUp,
  faCircleExclamation,
  faRotate,
  faTableCells,
} from '@fortawesome/free-solid-svg-icons';
import { NgbCollapse } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TimeagoPipe } from 'ngx-timeago';
import { BbBottomSheet } from '../../../components/bb-bottom-sheet/bb-bottom-sheet';
import { BbPieceBar } from '../../../components/bb-piece-bar/bb-piece-bar';
import { BbPieceMap } from '../../../components/bb-piece-map/bb-piece-map';
import { BbProgress } from '../../../components/bb-progress/bb-progress';
import { variantForTorrentState } from '../../../components/bb-progress/torrent-state-variant';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbTooltip } from '../../../directives/bb-tooltip';
import { LongPressDirective } from '../../../directives/long-press';
import { QbLogEntry } from '../../../models/qbittorrent.model';
import { FileSizePerSecPipe } from '../../../pipes/filesize-per-sec-pipe';
import { FilesizePipe } from '../../../pipes/filesize-pipe';
import { HumanizeDurationPipe } from '../../../pipes/humanize-duration-pipe';
import { LocalTimestampPipe } from '../../../pipes/local-timestamp-pipe';
import { RatioLimitPipe } from '../../../pipes/ratio-limit-pipe';
import { RatioPipe } from '../../../pipes/ratio-pipe';
import { SpeedLimitPipe } from '../../../pipes/speed-limit-pipe';
import { TimeLimitPipe } from '../../../pipes/time-limit-pipe';
import { LabelColorsService } from '../../../services/label-colors.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { ToastService } from '../../../services/toast.service';
import { setModalInput } from '../../../utils/modal-input';
import { splitTags } from '../../../utils/split-tags';
import { TorrentDetailsActionsService } from '../torrent-details-actions.service';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';
import { NoteCard } from './note-card/note-card';

/** Longer than the time between the two clicks of a double click. */
export const COPY_DELAY_MS = 250;

/** The rows a double click (mouse) or a long press (touch) edits. */
type EditableField = 'name' | 'save-path' | 'category' | 'tags';

@Component({
  selector: 'app-general',
  imports: [
    BbSwitch,
    BbSectionCard,
    BbSpinner,
    DecimalPipe,
    LocalTimestampPipe,
    TimeagoPipe,
    FilesizePipe,
    FileSizePerSecPipe,
    HumanizeDurationPipe,
    SpeedLimitPipe,
    BbProgress,
    BbPieceBar,
    BbPieceMap,
    BbBottomSheet,
    FontAwesomeModule,
    NgbCollapse,
    BbTooltip,
    RatioLimitPipe,
    RatioPipe,
    TimeLimitPipe,
    LongPressDirective,
    NoteCard,
    TranslatePipe,
  ],
  templateUrl: './general.html',
  styleUrl: './general.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class General implements TorrentDetailTabComponent {
  private readonly dataService = inject(TorrentDetailsDataService);
  public readonly actionsService = inject(TorrentDetailsActionsService);
  private readonly clipboard = inject(Clipboard);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public icons: Record<string, IconDefinition> = {
    faCircleExclamation,
    faArrowDown,
    faArrowUp,
    faRotate,
    faTableCells,
  };

  public readonly torrent = this.dataService.torrent;
  public readonly localPath = this.dataService.localPath;
  public readonly errorLog = this.dataService.errorLog;
  protected readonly errorLogStatus = this.dataService.errorLogStatus;
  protected readonly pieces = this.dataService.pieces;
  protected readonly pieceFiles = this.dataService.pieceFiles;
  protected readonly pieceSheetOpen = signal(false);
  private pieceMapOpen = false;
  public errorLogExpanded = signal(false);
  protected readonly focusNote = this.dataService.context()['focusNote'] === true;

  public readonly stateVariant = computed(() => {
    const state = this.torrent()?.data.state;
    return state ? variantForTorrentState(state) : 'secondary';
  });

  protected readonly labelColors = inject(LabelColorsService);
  private readonly platform = inject(PlatformService);
  private readonly modalLauncher = inject(ModalLauncherService);
  protected readonly isTouch = this.platform.isTouch;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelCopy());
  }

  /**
   * A click or tap on a row copies its value. With a mouse, an editable row waits out the double
   * click time first, so a double click edits without copying as well.
   */
  public onCopy(fieldKey: string, value: string, editable = false): void {
    if (!value) return;
    this.cancelCopy();
    if (editable && !this.isTouch()) {
      this.copyTimer = setTimeout(() => {
        this.copyTimer = null;
        this.toClipboard(fieldKey, value);
      }, COPY_DELAY_MS);
      return;
    }
    this.toClipboard(fieldKey, value);
  }

  /** A double click edits with a mouse; on touch a long press does (see `edit`). */
  public onEditGesture(field: EditableField): void {
    if (this.isTouch()) return;
    this.cancelCopy();
    this.edit(field);
  }

  /** Opens the same dialog as the Actions menu. */
  public edit(field: EditableField): void {
    switch (field) {
      case 'name':
        this.actionsService.rename();
        break;
      case 'save-path':
        this.actionsService.setSavePath();
        break;
      case 'category':
        this.actionsService.changeCategory();
        break;
      case 'tags':
        this.actionsService.changeTags();
        break;
    }
  }

  /** A sheet on a phone, a window elsewhere. */
  protected async openPieceMap(): Promise<void> {
    void this.dataService.fetchPieceFiles();
    if (this.platform.isPhone()) {
      this.pieceSheetOpen.set(true);
      return;
    }
    if (this.pieceMapOpen) return;
    this.pieceMapOpen = true;
    try {
      const { PieceMap } = await import('../../piece-map/piece-map');
      const ref = this.modalLauncher.open(PieceMap, { kind: 'page', size: 'lg', centered: true });
      setModalInput(ref, 'name', this.torrent()?.data.name ?? '');
      setModalInput(ref, 'source', {
        states: this.pieces,
        files: this.pieceFiles,
        variant: this.stateVariant,
      });
      await ref.result.catch(() => undefined);
    } finally {
      this.pieceMapOpen = false;
    }
  }

  private cancelCopy(): void {
    if (this.copyTimer) clearTimeout(this.copyTimer);
    this.copyTimer = null;
  }

  public toClipboard(fieldKey: string, value: string): void {
    const field = this.translateService.instant(
      `components.modals.torrent-details.general.${fieldKey}`,
    );
    this.clipboard.copy(value);
    this.toastService.copied(value, field);
  }

  public tagList(): string[] {
    return splitTags(this.torrent()?.data.tags);
  }

  public isDownloading(): boolean {
    return (
      this.torrent()?.data.state === 'downloading' ||
      this.torrent()?.data.state === 'pausedDL' ||
      this.torrent()?.data.state === 'stoppedDL' ||
      this.torrent()?.data.state === 'queuedDL' ||
      this.torrent()?.data.state === 'stalledDL' ||
      this.torrent()?.data.state === 'checkingDL' ||
      this.torrent()?.data.state === 'forcedDL'
    );
  }

  public parseFileErrorReason(message: string): { reason: string; short: string } {
    const match = message.match(/Reason:\s*"(.*)"\s*$/);
    const reason = match ? match[1] : message;
    const errorMatch = reason.match(/error:\s*(.+)$/i);
    const short = errorMatch ? errorMatch[1] : reason;
    return { reason, short };
  }

  public rawLogJson(entry: QbLogEntry): string {
    return JSON.stringify(entry, null, 4);
  }

  public toggleErrorLog(): void {
    this.errorLogExpanded.update((v) => !v);
  }
}
