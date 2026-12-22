import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewChild,
  afterNextRender,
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
import { NgSelectComponent } from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { PlatformService } from '../../services/platform.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { BbPopover } from '../bb-popover/bb-popover';

@Component({
  selector: 'app-tag-select',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NgSelectComponent, TranslatePipe, BbPopover],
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

  private readonly serverStoreService = inject(ServerStoreService);
  private readonly qbService = inject(QbService);
  private readonly platform = inject(PlatformService);

  public tags = signal<string[]>([]);
  public selectControl = new FormControl<string[]>([]);

  private onChange: (value: string[] | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    void this.loadAllTags();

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

  private async loadAllTags(): Promise<void> {
    try {
      const tags = await this.qbService.torrents.tags(
        this.serverStoreService.currentServerId() as string,
      );
      this.tags.set([...tags].sort((a, b) => a.localeCompare(b)));
    } catch (err) {
      console.error(TagSelect.name, 'loadAllTags', 'Failed to get torrent tags!', err);
    }
  }
}
