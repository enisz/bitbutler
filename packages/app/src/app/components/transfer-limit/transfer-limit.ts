import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  WritableSignal,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  FormGroup,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbOptionText } from '../../directives/bb-option-text';
import { SpeedLimitPipe } from '../../pipes/speed-limit-pipe';
import { BbRadio } from '../form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../form-controls/bb-radio-group/bb-radio-group';

export type TransferLimitMode = 'custom' | 'no-limit';

export type TransferLimitValue = {
  uploadLimit: number | null;
  downloadLimit: number | null;
};

let nextId = 0;

@Component({
  selector: 'app-transfer-limit',
  imports: [
    BbRadioGroup,
    BbRadio,
    BbOptionText,
    ReactiveFormsModule,
    TranslatePipe,
    SpeedLimitPipe,
  ],
  templateUrl: './transfer-limit.html',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TransferLimit),
      multi: true,
    },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => TransferLimit), multi: true },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TransferLimit implements ControlValueAccessor, Validator {
  // Unique element ids, as a page can hold more than one (global and alternative limits).
  protected readonly idPrefix = `transfer-limit-${nextId++}-`;

  /** Sub-texts of the No limit / Custom cards, when the generic ones do not fit the context. */
  public readonly noLimitSub = input<string>();
  public readonly customSub = input<string>();

  private readonly cdr = inject(ChangeDetectorRef);

  public form = new FormGroup({
    uploadLimit: new FormControl<number | null>({ value: null, disabled: true }),
    downloadLimit: new FormControl<number | null>({ value: null, disabled: true }),
  });

  /** Disabled from the form: the mode cards are locked along with the value fields. */
  protected readonly disabled = signal(false);
  public uploadMode = signal<TransferLimitMode>('no-limit');
  public downloadMode = signal<TransferLimitMode>('no-limit');

  private onChange: (value: TransferLimitValue) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.emitChange());
  }

  public setUploadMode(mode: TransferLimitMode): void {
    this.uploadMode.set(mode);
    this.syncControl(this.form.controls.uploadLimit, mode);
    this.emitChange();
    this.touch();
  }

  public setDownloadMode(mode: TransferLimitMode): void {
    this.downloadMode.set(mode);
    this.syncControl(this.form.controls.downloadLimit, mode);
    this.emitChange();
    this.touch();
  }

  private syncControl(control: FormControl<number | null>, mode: TransferLimitMode): void {
    if (mode === 'custom') {
      control.enable({ emitEvent: false });
    } else {
      control.disable({ emitEvent: false });
    }
  }

  private emitChange(): void {
    this.onChange({
      uploadLimit: this.uploadMode() === 'custom' ? this.form.controls.uploadLimit.value : null,
      downloadLimit:
        this.downloadMode() === 'custom' ? this.form.controls.downloadLimit.value : null,
    });
  }

  /** A typed value is committed here, which is what a control with updateOn: 'blur' waits for. */
  public touch(): void {
    this.onTouched();
  }

  /** A negative speed means nothing to qBittorrent, so it must not reach the server. */
  public validate(): ValidationErrors | null {
    const negative =
      (this.uploadMode() === 'custom' && (this.form.controls.uploadLimit.value ?? 0) < 0) ||
      (this.downloadMode() === 'custom' && (this.form.controls.downloadLimit.value ?? 0) < 0);
    return negative ? { min: true } : null;
  }

  public writeValue(value: TransferLimitValue | null): void {
    this.applyValue(this.uploadMode, this.form.controls.uploadLimit, value?.uploadLimit ?? null);
    this.applyValue(
      this.downloadMode,
      this.form.controls.downloadLimit,
      value?.downloadLimit ?? null,
    );
    this.cdr.markForCheck();
  }

  private applyValue(
    modeSignal: WritableSignal<TransferLimitMode>,
    control: FormControl<number | null>,
    apiValue: number | null,
  ): void {
    if (apiValue !== null && apiValue > 0) {
      modeSignal.set('custom');
      control.setValue(apiValue, { emitEvent: false });
      control.enable({ emitEvent: false });
    } else {
      modeSignal.set('no-limit');
      control.setValue(null, { emitEvent: false });
      control.disable({ emitEvent: false });
    }
  }

  public registerOnChange(fn: (value: TransferLimitValue) => void): void {
    this.onChange = fn;
  }

  public registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  public setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
    if (isDisabled) {
      this.form.disable({ emitEvent: false });
    } else {
      if (this.uploadMode() === 'custom')
        this.form.controls.uploadLimit.enable({ emitEvent: false });
      if (this.downloadMode() === 'custom')
        this.form.controls.downloadLimit.enable({ emitEvent: false });
    }
  }
}
