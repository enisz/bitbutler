import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormGroup } from '@angular/forms';

export interface AutoSaveOptions<TForm extends AbstractControl, TPayload extends object> {
  form: TForm;
  toPayload: (raw: ReturnType<TForm['getRawValue']>) => TPayload;
  save: (changed: Partial<TPayload>) => Promise<void>;
  onError: (error: unknown) => void;
}

export interface AutoSave {
  readonly saving: Signal<boolean>;
  /** Re-reads the form as the saved baseline, e.g. after loading stored values into it. */
  reset(): void;
}

function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) =>
      isEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

/**
 * Puts back the saved value of every control that was part of a failed save, leaving alone
 * anything the user has edited since.
 */
function revert(control: AbstractControl, failed: unknown, saved: unknown): void {
  if (isEqual(failed, saved)) return;

  if (
    control instanceof FormGroup ||
    (control instanceof FormArray && control.length === (saved as unknown[]).length)
  ) {
    for (const [key, child] of Object.entries(control.controls)) {
      revert(
        child as AbstractControl,
        (failed as Record<string, unknown>)[key],
        (saved as Record<string, unknown>)[key],
      );
    }
    return;
  }

  if (isEqual(control.getRawValue(), failed)) control.setValue(saved, { emitEvent: false });
}

/**
 * Saves a settings form as it is edited: only the changed payload keys are sent, one save at a
 * time, and a failed save puts the old values back. Call it in an injection context.
 */
export function createAutoSave<TForm extends AbstractControl, TPayload extends object>(
  options: AutoSaveOptions<TForm, TPayload>,
): AutoSave {
  const { form, toPayload, save, onError } = options;
  const destroyRef = inject(DestroyRef);
  const pending = signal(0);

  let savedRaw = form.getRawValue();
  let baseline = toPayload(savedRaw);
  let queue = Promise.resolve();

  const flush = async (): Promise<void> => {
    if (form.invalid) return;

    const raw = form.getRawValue();
    const payload = toPayload(raw);
    const changed: Partial<TPayload> = {};
    for (const key of Object.keys(payload) as (keyof TPayload)[]) {
      if (!isEqual(payload[key], baseline[key])) changed[key] = payload[key];
    }
    if (Object.keys(changed).length === 0) return;

    try {
      await save(changed);
      baseline = { ...baseline, ...changed };
      savedRaw = raw;
    } catch (error) {
      revert(form, raw, savedRaw);
      onError(error);
    }
  };

  form.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
    pending.update((count) => count + 1);
    queue = queue
      .then(flush)
      .catch((error) => onError(error))
      .finally(() => pending.update((count) => count - 1));
  });

  return {
    saving: computed(() => pending() > 0),
    reset: () => {
      savedRaw = form.getRawValue();
      baseline = toPayload(savedRaw);
    },
  };
}
