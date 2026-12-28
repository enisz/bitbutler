import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  ReactiveFormsModule,
} from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbTypeahead, PlacementArray } from '@ng-bootstrap/ng-bootstrap';
import { DropdownPosition, NgSelectComponent } from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { DEFAULT_GENERAL_SETTINGS, SavePathInputType } from '../../models/general-settings.model';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { PlatformService } from '../../services/platform.service';
import { SavePathTypeaheadService } from './save-path-typeahead.service';

export type SavePathSelectPosition = 'top' | 'bottom';

let nextId = 0;

@Component({
  selector: 'app-save-path-select',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    NgSelectComponent,
    NgbTypeahead,
    FontAwesomeModule,
    TranslatePipe,
  ],
  templateUrl: './save-path-select.html',
  styleUrls: ['./save-path-select.scss'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SavePathSelect),
      multi: true,
    },
    SavePathTypeaheadService,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavePathSelect implements ControlValueAccessor {
  readonly autofocus = input(false);
  readonly clearable = input(false);
  readonly label = input<string | null>(null);
  readonly placeholder = input<string | null>(null);
  /** One short line shown under the field. */
  readonly help = input<string | null>(null);
  readonly inputType = input<SavePathInputType | null>(null);
  readonly position = input<SavePathSelectPosition | null>(null);

  private readonly ngselect = viewChild<NgSelectComponent>('ngselect');
  private readonly typeaheadInput = viewChild<ElementRef<HTMLInputElement>>('typeaheadInput');

  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly platform = inject(PlatformService);
  public readonly typeaheadService = inject(SavePathTypeaheadService);

  public readonly icons = { faXmark };

  protected readonly helpId = `save-path-select-help-${nextId++}`;
  protected readonly inputAttrs = computed(
    (): Record<string, string> => (this.help() ? { 'aria-describedby': this.helpId } : {}),
  );

  private readonly generalSettings = toSignal(this.generalSettingsService.asObservable(), {
    initialValue: DEFAULT_GENERAL_SETTINGS,
  });

  public readonly resolvedInputType = computed(
    () => this.inputType() ?? this.generalSettings().savePath.inputType,
  );

  public readonly resolvedDropdownPosition = computed<DropdownPosition>(
    () => this.position() ?? 'auto',
  );

  public readonly resolvedPlacement = computed<PlacementArray>(
    () => this.position() ?? ['bottom-start', 'bottom-end', 'top-start', 'top-end'],
  );

  // The suggestions render on <body> (container="body"): inside a section card, whose
  // `overflow: hidden` keeps its rounded corners, they would be cut off or flipped above the
  // field. Out there they no longer size to the input's box, so match the field's width here.
  public readonly typeaheadPopperOptions = (
    options: Parameters<NgbTypeahead['popperOptions']>[0],
  ): Parameters<NgbTypeahead['popperOptions']>[0] => ({
    ...options,
    modifiers: [
      ...(options.modifiers ?? []),
      {
        name: 'matchInputWidth',
        enabled: true,
        phase: 'beforeWrite',
        requires: ['computeStyles'],
        fn: ({ state }) => {
          state.styles['popper'].minWidth = `${state.rects.reference.width}px`;
        },
      },
    ],
  });

  public paths = this.typeaheadService.paths;

  public selectControl = new FormControl<string | null>(null);

  public readonly controlValue = toSignal(this.selectControl.valueChanges, {
    initialValue: this.selectControl.value,
  });

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.selectControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.onChange(value);
      // While the path is being typed, "touched" waits for the blur: that is what commits it
      // for a control with updateOn: 'blur'.
      if (!this.isTyping()) this.onTouched();
    });

    afterNextRender(() => {
      // On touch a focused field opens the keyboard over half the screen.
      if (this.autofocus() && !this.platform.isTouch()) {
        this.ngselect()?.focus();
        this.typeaheadInput()?.nativeElement.focus();
      }
    });
  }

  /** Commits the typed path: on blur, and on Enter before the form it sits in submits. */
  public onTypeaheadBlur(): void {
    this.onTouched();
  }

  private isTyping(): boolean {
    const input = this.typeaheadInput()?.nativeElement;
    return !!input && input === document.activeElement;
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

  setDisabledState(isDisabled: boolean): void {
    if (isDisabled) {
      this.selectControl.disable();
    } else {
      this.selectControl.enable();
    }
  }

  addTag = (term: string): string => term.trim();

  public clearValue(): void {
    this.selectControl.setValue(null);
  }
}
