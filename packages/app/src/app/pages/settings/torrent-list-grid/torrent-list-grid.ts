import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  NgLabelTemplateDirective,
  NgOptionTemplateDirective,
  NgSelectComponent,
} from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { take, tap } from 'rxjs';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { BbRadio } from '../../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../../components/form-controls/bb-radio-group/bb-radio-group';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import { BbOptionText } from '../../../directives/bb-option-text';
import {
  CARD_SORT_KEYS,
  CardSortKey,
  DEFAULT_TORRENT_LIST_GRID_SETTINGS,
  RowDoubleClickAction,
  TorrentListGridSettings,
  TorrentListView,
} from '../../../models/torrent-list-grid.model';
import { PlatformService } from '../../../services/platform.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { AutoSave, createAutoSave } from '../../../utils/auto-save';
import { injectSaveErrorToast } from '../../../utils/save-error-toast';
import { SettingsTabComponent } from '../settings.interface';

@Component({
  selector: 'app-torrent-list-grid',
  standalone: true,
  imports: [
    BbRadio,
    BbRadioGroup,
    BbSwitch,
    BbOptionText,
    BbSectionCard,
    BbSpinner,
    ReactiveFormsModule,
    NgSelectComponent,
    NgLabelTemplateDirective,
    NgOptionTemplateDirective,
    TranslatePipe,
  ],
  templateUrl: './torrent-list-grid.html',
  styleUrl: './torrent-list-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TorrentListGrid implements SettingsTabComponent {
  private readonly torrentListGridSettingsService = inject(TorrentListGridSettingsService);
  private readonly destroyRef = inject(DestroyRef);

  // A phone always shows cards, so there is nothing to choose.
  protected readonly isPhone = inject(PlatformService).isPhone;
  protected readonly isTouch = inject(PlatformService).isTouch;
  private readonly view = signal<TorrentListView>('grid');
  // Pagination, the animations and inline editing only exist in the grid.
  protected readonly gridShown = computed(() => !this.isPhone() && this.view() === 'grid');

  public settings$ = this.torrentListGridSettingsService.asObservable().pipe(
    take(1),
    tap((settings: TorrentListGridSettings) => {
      this.initializeForm(settings);
      this.loaded.set(true);
    }),
  );

  public torrentListGridForm = new FormGroup({
    view: new FormControl<TorrentListView>('grid'),
    pagination: new FormControl(false),
    animateRows: new FormControl(false),
    animateColumns: new FormControl(false),
    compactRows: new FormControl(false),
    pausePollingOnModal: new FormControl(false),
    rowDoubleClickAction: new FormControl<RowDoubleClickAction>('DETAILS'),
  });

  /**
   * The list sort, shared by the cards and the grid. It is kept between sessions, so what is
   * chosen here is the sort the cards open with. Saved on its own, outside the options form.
   */
  public readonly sortForm = new FormGroup({
    key: new FormControl<CardSortKey>('added_on', { nonNullable: true }),
    desc: new FormControl(true, { nonNullable: true }),
  });
  protected readonly sortKeys = [...CARD_SORT_KEYS];
  private readonly listState = inject(TorrentListStateService);

  public loaded = signal(false);
  private readonly autoSave: AutoSave;

  constructor() {
    this.torrentListGridForm.controls.view.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((view) => this.view.set(view ?? 'grid'));

    const showSortError = injectSaveErrorToast();
    this.sortForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.listState.applySort(this.sortForm.getRawValue()).catch(showSortError);
    });

    this.autoSave = createAutoSave({
      form: this.torrentListGridForm,
      toPayload: (raw) => raw,
      save: () => this.save(),
      onError: this.revertingOnError(),
    });

    this.torrentListGridSettingsService
      .asObservable()
      .pipe(take(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((settings) => {
        this.initializeForm(settings);
        this.loaded.set(true);
      });
  }

  private initializeForm(settings: TorrentListGridSettings) {
    this.torrentListGridForm.patchValue(
      {
        view: settings.view ?? 'grid',
        pagination: settings.pagination,
        animateRows: settings.animateRows,
        animateColumns: settings.animateColumns,
        compactRows: settings.compactRows ?? false,
        pausePollingOnModal: settings.pausePollingOnModal ?? false,
        rowDoubleClickAction: settings.rowDoubleClickAction,
      },
      { emitEvent: false },
    );

    this.sortForm.setValue(settings.listSort ?? DEFAULT_TORRENT_LIST_GRID_SETTINGS.listSort, {
      emitEvent: false,
    });
    this.view.set(settings.view ?? 'grid');
    this.autoSave.reset();
  }

  // The failed save has already put the form back; what is shown follows it.
  private revertingOnError(): (error: unknown) => void {
    const showError = injectSaveErrorToast();
    return (error) => {
      this.view.set(this.torrentListGridForm.controls.view.value ?? 'grid');
      showError(error);
    };
  }

  private async save(): Promise<void> {
    await this.torrentListGridSettingsService.update((settings) => this.merge(settings));
  }

  private merge(settings: TorrentListGridSettings): TorrentListGridSettings {
    const formValue = this.torrentListGridForm.getRawValue();
    return {
      ...settings,
      view: formValue.view ?? settings.view,
      pagination: formValue.pagination ?? settings.pagination,
      animateRows: formValue.animateRows ?? settings.animateRows,
      animateColumns: formValue.animateColumns ?? settings.animateColumns,
      compactRows: formValue.compactRows ?? settings.compactRows,
      pausePollingOnModal: formValue.pausePollingOnModal ?? settings.pausePollingOnModal,
      rowDoubleClickAction: formValue.rowDoubleClickAction ?? settings.rowDoubleClickAction,
    };
  }
}
