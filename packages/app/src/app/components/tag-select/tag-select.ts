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
import { TorrentStoreService } from '../../services/torrent-store.service';

@Component({
  selector: 'app-tag-select',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    NgLabelTemplateDirective,
    NgOptionTemplateDirective,
    NgSelectComponent,
    TranslatePipe,
  ],
  templateUrl: './tag-select.html',
  styleUrls: ['./tag-select.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TagSelect),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TagSelect implements ControlValueAccessor {
  readonly autofocus = input(false);
  @ViewChild('ngselect') ngselect!: NgSelectComponent;

  protected readonly labelColors = inject(LabelColorsService);
  private readonly platform = inject(PlatformService);
  private readonly torrentStore = inject(TorrentStoreService);

  /** From the polling, which keeps them up to date. New tags are created by adding the torrent. */
  public readonly tags = computed(() =>
    [...this.torrentStore.tagsSet()].sort((a, b) => a.localeCompare(b)),
  );
  public selectControl = new FormControl<string[]>([]);

  private onChange: (value: string[] | null) => void = () => {};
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

  writeValue(value: string[]): void {
    this.selectControl.setValue(value, { emitEvent: false });
  }

  registerOnChange(fn: (value: string[] | null) => void): void {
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
}
