import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { BbDigits } from '../../../directives/bb-digits';
import { BbRadio } from '../bb-radio-group/bb-radio';
import { BbRadioGroup } from '../bb-radio-group/bb-radio-group';

/** What qBittorrent stores for a count without a limit. */
const NO_LIMIT = -1;

/**
 * A limit in one row: no limit, or a whole number of at least `min`. Its value is a number, -1
 * for no limit. The number is given on when its field is left; one that cannot be used is put back.
 */
@Component({
  selector: 'app-bb-limit',
  imports: [BbDigits, BbRadio, BbRadioGroup, TranslatePipe],
  templateUrl: './bb-limit.html',
  styleUrl: './bb-limit.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => BbLimit), multi: true }],
})
export class BbLimit implements ControlValueAccessor {
  /** The id of the element that names the limit. */
  public readonly labelledBy = input.required<string>();
  /** The smallest limit. Leave it at 1 where qBittorrent takes 0 for no limit. */
  public readonly min = input(1);
  /** The number to start from when there was no limit before. */
  public readonly suggested = input.required<number>();

  protected readonly custom = signal(false);
  protected readonly number = linkedSignal(() => this.suggested());
  protected readonly invalid = signal(false);
  protected readonly disabled = signal(false);

  private onChange: (value: number) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  public writeValue(value: number | null): void {
    const limited = value !== null && value !== undefined && value >= this.min();
    this.custom.set(limited);
    if (limited) this.number.set(value);
    this.invalid.set(false);
  }

  public registerOnChange(fn: (value: number) => void): void {
    this.onChange = fn;
  }

  public registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  public setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected isValid(text: string): boolean {
    return /^\d+$/.test(text) && Number(text) >= this.min();
  }

  protected setCustom(custom: boolean): void {
    this.custom.set(custom);
    this.invalid.set(false);
    this.onChange(custom ? this.number() : NO_LIMIT);
    this.onTouched();
  }

  protected onBlur(field: HTMLInputElement): void {
    if (this.isValid(field.value)) {
      const value = Number(field.value);
      if (value !== this.number()) {
        this.number.set(value);
        this.onChange(value);
      }
    }
    field.value = String(this.number());
    this.invalid.set(false);
    this.onTouched();
  }
}
