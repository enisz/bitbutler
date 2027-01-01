import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  contentChildren,
  forwardRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { isNarrow, observeWidth } from '../../../utils/observe-width';
import { BbRadio } from './bb-radio';

export type BbRadioGroupAppearance = 'list' | 'cards' | 'tiles' | 'segmented';

export type BbRadioGroupNarrow = 'auto' | 'segmented' | 'list';

/** Below this width option cards give way to a segmented control or a compact list. */
const NARROW_BELOW = 480;

let nextId = 0;

/**
 * A single choice among `app-bb-radio` children, bound to a form or used with `[(value)]`.
 *
 * Appearances:
 * - `list` (default): one radio per row, with optional sub-text
 * - `cards`: option cards - boxed radios with a title and a one-line sub-text, side by side;
 *   `columns` sets how many fit in a row (default: all of them), and a narrow group falls back
 *   to one per row
 * - `tiles`: fixed-size square tiles without a radio circle, an icon (`[bbRadioIcon]` content
 *   of each radio) above the label, wrapping as needed (language, theme family and mode)
 * - `segmented`: one row of equal segments in a single frame, for a few short labels
 *
 * In a narrow container cards become a segmented control (3 options or fewer) or a compact list;
 * `narrow` overrides which.
 *
 * The radios share a generated `name`, so arrow keys move the choice natively.
 * Label the group with `aria-label` or `aria-labelledby` on the host.
 */
@Component({
  selector: 'app-bb-radio-group',
  templateUrl: './bb-radio-group.html',
  styleUrl: './bb-radio-group.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => BbRadioGroup), multi: true },
  ],
  host: {
    role: 'radiogroup',
    '[class.bb-radio-group--list]': "appearance() === 'list'",
    '[class.bb-radio-group--cards]': "appearance() === 'cards'",
    '[class.bb-radio-group--tiles]': "appearance() === 'tiles'",
    '[class.bb-radio-group--segmented]': "narrowMode() === 'segmented'",
    '[class.bb-radio-group--compact]': "narrowMode() === 'list'",
    '[style.--bb-radio-columns]': 'columnCount()',
  },
})
export class BbRadioGroup<T = unknown> implements ControlValueAccessor {
  public readonly value = model<T | null>(null);
  public readonly appearance = input<BbRadioGroupAppearance>('list');
  public readonly columns = input<number>();
  public readonly disabled = input(false);
  public readonly narrow = input<BbRadioGroupNarrow>('auto');

  public readonly name = `bb-radio-group-${nextId++}`;

  private readonly radios = contentChildren(forwardRef(() => BbRadio));
  private readonly disabledByForm = signal(false);
  private onChange: (value: T) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  private readonly isNarrow = isNarrow(observeWidth(inject(ElementRef)), NARROW_BELOW);

  public readonly narrowMode = computed<'none' | 'segmented' | 'list'>(() => {
    if (this.appearance() === 'segmented') return 'segmented';
    if (this.appearance() !== 'cards' || !this.isNarrow()) return 'none';
    const narrow = this.narrow();
    if (narrow !== 'auto') return narrow;
    return this.radios().length <= 3 ? 'segmented' : 'list';
  });

  protected readonly selectedSub = computed(() =>
    this.radios()
      .find((radio) => radio.value() === this.value())
      ?.sub(),
  );

  protected readonly columnCount = computed(() => this.columns() ?? this.radios().length);
  public readonly isDisabled = computed(() => this.disabled() || this.disabledByForm());

  public select(value: T): void {
    this.value.set(value);
    this.onChange(value);
  }

  public touch(): void {
    this.onTouched();
  }

  public writeValue(value: T | null): void {
    this.value.set(value);
  }

  public registerOnChange(fn: (value: T) => void): void {
    this.onChange = fn;
  }

  public registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  public setDisabledState(isDisabled: boolean): void {
    this.disabledByForm.set(isDisabled);
  }
}
