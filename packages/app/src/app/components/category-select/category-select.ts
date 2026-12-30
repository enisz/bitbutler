import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewChild,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';
import {
  NgLabelTemplateDirective,
  NgOptionTemplateDirective,
  NgSelectComponent,
} from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { LabelColorsService } from '../../services/label-colors.service';
import { PlatformService } from '../../services/platform.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';

let nextId = 0;

@Component({
  selector: 'app-category-select',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    NgLabelTemplateDirective,
    NgOptionTemplateDirective,
    NgSelectComponent,
    TranslatePipe,
  ],
  templateUrl: './category-select.html',
  styleUrls: ['./category-select.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CategorySelect),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategorySelect implements ControlValueAccessor {
  @ViewChild('ngselect') ngselect!: NgSelectComponent;
  readonly autofocus = input(false);

  private readonly serverStoreService = inject(ServerStoreService);
  private readonly qbService = inject(QbService);
  protected readonly labelColors = inject(LabelColorsService);
  private readonly platform = inject(PlatformService);
  private readonly torrentStore = inject(TorrentStoreService);

  protected readonly helpId = `category-select-help-${nextId++}`;
  /** The line under the field that says what a category changes. */
  readonly help = input(true);
  protected readonly inputAttrs = computed((): Record<string, string> =>
    this.help() ? { 'aria-describedby': this.helpId } : {},
  );

  /** Created here (Set category) and not yet in the polling's list. */
  private readonly created = signal<string[]>([]);
  /** From the polling, which keeps them up to date, plus the ones created here since. */
  public readonly categories = computed(() => {
    const known = [...this.torrentStore.categoriesMap().keys()];
    return [...known, ...this.created().filter((name) => !known.includes(name))];
  });
  public selectControl = new FormControl<string | null>(null);

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.selectControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.onChange(value);
      this.onTouched();
    });

    afterNextRender(() => {
      // On touch a focused field opens the keyboard over half the screen.
      if (this.autofocus() && !this.platform.isTouch()) {
        this.ngselect.focus();
      }
    });
  }

  writeValue(value: string | null): void {
    // ng-select takes '' as a chosen value and would show its clear button over an empty field.
    this.selectControl.setValue(value || null, { emitEvent: false });
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState?(isDisabled: boolean): void {
    if (isDisabled) {
      this.selectControl.disable();
    } else {
      this.selectControl.enable();
    }
  }

  addTag = (term: string): string => term.trim();

  public async ensureCategoryExists(): Promise<boolean> {
    const value = (this.selectControl.value ?? '').trim();
    if (!value || this.categories().includes(value)) {
      return true;
    }

    try {
      await this.qbService.torrents.createCategory(
        this.serverStoreService.currentServerId() as string,
        value,
        '',
      );
      this.created.update((names) => [...names, value]);
      return true;
    } catch {
      return false;
    }
  }
}
