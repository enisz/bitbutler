import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { faFloppyDisk, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { INVALID_FILENAME_CHARS } from '../../app.const';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { AutofocusDirective } from '../../directives/autofocus';

export function fileNameValidator(taken: () => readonly string[]): ValidatorFn {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const name = (control.value ?? '').trim();
    if (!name) return { required: true };
    if (!INVALID_FILENAME_CHARS.test(name)) return { pattern: true };
    if (taken().includes(name)) return { taken: true };
    return null;
  };
}

/** Asks for a new name of a file or folder in a torrent. Closes with the trimmed name. */
@Component({
  selector: 'app-rename-file',
  imports: [ReactiveFormsModule, TranslatePipe, BbBtnContent, AutofocusDirective],
  templateUrl: './rename-file.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RenameFile implements OnInit {
  public readonly name = input.required<string>();
  public readonly kind = input<'file' | 'dir'>('file');
  /** Names of the other entries in the same folder. */
  public readonly siblingNames = input<readonly string[]>([]);

  public readonly activeModal = inject(NgbActiveModal);
  protected readonly icons = { faFloppyDisk, faXmark };

  public readonly control = new FormControl('', {
    nonNullable: true,
    validators: fileNameValidator(() => this.siblingNames()),
  });
  private readonly value = toSignal(this.control.valueChanges, { initialValue: '' });

  protected readonly errorKey = computed(() => {
    this.value();
    const errors = this.control.errors;
    if (!errors || !this.control.dirty) return null;
    if (errors['required']) return 'components.bb-file-tree.validation.required';
    if (errors['pattern']) return 'components.bb-file-tree.validation.pattern';
    return 'components.bb-file-tree.validation.taken';
  });

  protected readonly canSave = computed(() => {
    // Read first: the control is no signal, so without this an invalid name would be the last
    // one that is checked.
    const name = this.value().trim();
    return this.control.valid && name !== this.name();
  });

  public ngOnInit(): void {
    this.control.setValue(this.name());
  }

  public hasUnsavedChanges(): boolean {
    return this.control.dirty;
  }

  public submit(): void {
    if (!this.canSave()) return;
    this.activeModal.close(this.control.value.trim());
  }
}
