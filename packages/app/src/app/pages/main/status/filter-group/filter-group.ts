import { NgClass } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { IconDefinition, faChevronDown, faXmark } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, startWith } from 'rxjs/operators';
import { BbProgressVariant } from '../../../../components/bb-progress/bb-progress.types';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { LongPressDirective } from '../../../../directives/long-press';
import { LabelColor } from '../../../../models/label-color.model';
import { PlatformService } from '../../../../services/platform.service';

const FILTER_DEBOUNCE_MS = 150;

export interface FilterGroupAction {
  label: string;
  action: () => void;
}

export interface FilterItem {
  key: string;
  label: string;
  count: number;
  /** Shown in place of the count. */
  note?: string;
  /** Stays while the others are filtered. */
  pinned?: boolean;
  icon?: IconDefinition | IconDefinition[];
  variant?: BbProgressVariant;
  /** Of the icon. */
  color?: LabelColor | null;
}

export interface FilterItemMenu {
  key: string;
  event: MouseEvent;
}

@Component({
  selector: 'app-filter-group',
  standalone: true,
  imports: [
    NgClass,
    FontAwesomeModule,
    FormsModule,
    ReactiveFormsModule,
    BbTooltip,
    LongPressDirective,
    TranslatePipe,
  ],
  templateUrl: './filter-group.html',
  styleUrl: './filter-group.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterGroupComponent {
  readonly label = input.required<string>();
  readonly items = input<FilterItem[] | null>(null);
  readonly activeKeys = input.required<ReadonlySet<string>>();
  readonly showAll = input(true);
  readonly showAllCount = input.required<number>();
  /** The number behind the label, if it is not that of the items. */
  readonly labelCount = input<number | null>(null);
  readonly showFilter = input(false);
  readonly action = input<FilterGroupAction | null>(null);
  readonly initialOpen = input(true);
  /** A right click or a long press on an item emits `itemMenu`. */
  readonly hasMenu = input(false);

  readonly itemSelected = output<string>();
  readonly openChanged = output<boolean>();
  readonly itemMenu = output<FilterItemMenu>();

  protected readonly isTouch = inject(PlatformService).isTouch;

  public readonly icons = { faXmark, faChevronDown };
  public filterCtrl = new FormControl('', { nonNullable: true });
  private readonly openOverride = signal<boolean | null>(null);
  public readonly open = computed(() => this.openOverride() ?? this.initialOpen());

  public toggleOpen(): void {
    const next = !this.open();
    this.openOverride.set(next);
    this.openChanged.emit(next);
  }

  private readonly filterText = toSignal(
    this.filterCtrl.valueChanges.pipe(startWith(''), debounceTime(FILTER_DEBOUNCE_MS)),
    { initialValue: '' },
  );

  public readonly filteredItems = computed(() => {
    const text = this.filterText().toLowerCase();
    return (this.items() ?? []).filter(
      (item) => item.pinned || item.label.toLowerCase().includes(text),
    );
  });

  constructor() {
    effect(() => {
      const next = this.items() ?? [];
      const validKeys = new Set(next.map((i) => i.key));
      for (const key of this.activeKeys()) {
        if (!validKeys.has(key)) {
          this.itemSelected.emit(key);
        }
      }
    });
  }

  public clearFilter(): void {
    this.filterCtrl.reset();
  }

  public onItemSelected(key: string): void {
    this.itemSelected.emit(key);
  }

  protected onContextMenu(key: string, event: MouseEvent): void {
    if (!this.hasMenu()) return;
    event.preventDefault();
    // Touch devices raise this on a long press, which has its own handler.
    if (!this.isTouch()) this.itemMenu.emit({ key, event });
  }

  public isIconArray(icon: IconDefinition | IconDefinition[]): icon is IconDefinition[] {
    return Array.isArray(icon);
  }
}
