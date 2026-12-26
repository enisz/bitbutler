import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faArrowsRotate, faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { switchMap, tap } from 'rxjs';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbPopover } from '../../../components/bb-popover/bb-popover';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import {
  DEFAULT_STATUS_BAR_SETTINGS,
  StatusBarSettings,
} from '../../../models/status-bar-settings.model';
import { ConfirmService } from '../../../services/confirm.service';
import { PlatformService } from '../../../services/platform.service';
import { StatusBarSettingsService } from '../../../services/status-bar-settings.service';
import { createAutoSave } from '../../../utils/auto-save';
import { injectSaveErrorToast } from '../../../utils/save-error-toast';
import { SettingsTabComponent } from '../settings.interface';
import { StatusBarWidgetPreview } from './widget-preview/widget-preview';

interface Widget {
  id: string;
  label: string;
}

@Component({
  selector: 'app-status-bar',
  standalone: true,
  imports: [
    BbSectionCard,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    StatusBarWidgetPreview,
    BbSpinner,
    BbPopover,
    TranslatePipe,
    FontAwesomeModule,
    NgTemplateOutlet,
    BbBtnContent,
  ],
  templateUrl: './status-bar.html',
  styleUrl: './status-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBar implements SettingsTabComponent {
  private statusBarService = inject(StatusBarSettingsService);
  private readonly translateService = inject(TranslateService);
  private readonly confirmService = inject(ConfirmService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected readonly isTouch = inject(PlatformService).isTouch;
  protected readonly icons = { faArrowsRotate, faChevronLeft, faChevronRight };
  // Without the delay a swipe over an item would drag it instead of scrolling.
  public readonly dragStartDelay = computed(() => (this.isTouch() ? 300 : 0));

  private readonly MASTER_WIDGET_KEYS = [
    'connection-status',
    'nodes',
    'ratio',
    'alltime-ratio',
    'global-down',
    'alltime-down',
    'global-up',
    'alltime-up',
    'download-speed',
    'upload-speed',
    'free-space',
    'selection',
    'polling-indicator',
  ];

  private MASTER_WIDGETS: Record<string, string> = {};

  public available: Widget[] = [];
  public left: Widget[] = [];
  public right: Widget[] = [];

  // The widgets are plain arrays for drag and drop; this mirrors them so changes can be saved.
  private readonly layout = new FormControl<StatusBarSettings>(DEFAULT_STATUS_BAR_SETTINGS, {
    nonNullable: true,
  });
  private readonly autoSave = createAutoSave({
    form: this.layout,
    toPayload: (layout) => ({ layout }),
    save: () => this.statusBarService.save(this.layout.getRawValue()),
    onError: this.revertingOnError(),
  });

  private settings$ = this.translateService
    .get(this.MASTER_WIDGET_KEYS.map((key) => `pages.settings.tab.status-bar.widget.${key}`))
    .pipe(
      tap((translations) => {
        this.MASTER_WIDGET_KEYS.forEach((key) => {
          this.MASTER_WIDGETS[key] = translations[`pages.settings.tab.status-bar.widget.${key}`];
        });
      }),
      switchMap(() => this.statusBarService.asObservable()),
      tap((settings: StatusBarSettings) => {
        const placed = new Set([...settings.available, ...settings.left, ...settings.right]);
        const missing = this.MASTER_WIDGET_KEYS.filter((key) => !placed.has(key));
        this.available = this.mapIdsToWidgets([...settings.available, ...missing]);
        this.left = this.mapIdsToWidgets(settings.left);
        this.right = this.mapIdsToWidgets(settings.right);
        this.layout.setValue(this.toLayout(), { emitEvent: false });
        this.autoSave.reset();
      }),
    );

  public readonly settingsLoaded = toSignal(this.settings$, { initialValue: null });

  private mapIdsToWidgets(ids: string[]): Widget[] {
    return (ids ?? [])
      .filter((id) => !!this.MASTER_WIDGETS[id])
      .map((id) => ({ id, label: this.MASTER_WIDGETS[id] }));
  }

  /** Puts back the default widget layout, once confirmed. */
  public async restoreLayout(): Promise<void> {
    const confirmed = await this.confirmService.confirm(
      'pages.settings.tab.status-bar.restore-layout.confirm-title',
      'pages.settings.tab.status-bar.restore-layout.confirm-message',
      'pages.settings.tab.status-bar.restore-layout.label',
    );
    if (!confirmed) return;

    this.available = this.mapIdsToWidgets(DEFAULT_STATUS_BAR_SETTINGS.available);
    this.left = this.mapIdsToWidgets(DEFAULT_STATUS_BAR_SETTINGS.left);
    this.right = this.mapIdsToWidgets(DEFAULT_STATUS_BAR_SETTINGS.right);
    this.persist();
  }

  public drop(event: CdkDragDrop<Widget[]>): void {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
    }
    this.persist();
  }

  /** The non-drag way to reorder: one step towards the start (-1) or the end (1). */
  public move(list: Widget[], index: number, step: -1 | 1): void {
    moveItemInArray(list, index, index + step);
    this.persist();
  }

  private persist(): void {
    this.layout.setValue(this.toLayout());
  }

  private toLayout(): StatusBarSettings {
    return {
      available: this.available.map((w) => w.id),
      left: this.left.map((w) => w.id),
      right: this.right.map((w) => w.id),
    };
  }

  // The failed save has already put the control back; the arrays follow it.
  private revertingOnError(): (error: unknown) => void {
    const showError = injectSaveErrorToast();
    return (error) => {
      const saved = this.layout.getRawValue();
      this.available = this.mapIdsToWidgets(saved.available);
      this.left = this.mapIdsToWidgets(saved.left);
      this.right = this.mapIdsToWidgets(saved.right);
      this.changeDetector.markForCheck();
      showError(error);
    };
  }
}
