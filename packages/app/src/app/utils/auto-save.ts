import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormGroup } from '@angular/forms';

export interface AutoSaveOptions<TForm extends AbstractControl, TPayload extends object> {
  form: TForm;
  toPayload: (raw: ReturnType<TForm['getRawValue']>) => TPayload;
  save: (changed: Partial<TPayload>) => Promise<void>;
  onError: (error: unknown) => void;
  /** Top-level controls that only make sense together: one invalid holds all of them back. */
  linked?: string[][];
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

/** The form's value with every invalid control still at what was last saved. */
function valid(control: AbstractControl, raw: unknown, saved: unknown): unknown {
  if (control.valid || control.disabled) return raw;
  if (control.errors) return saved;

  if (control instanceof FormArray) {
    // A row added or removed: no telling which saved row an invalid one stands for.
    if (control.length !== (saved as unknown[]).length) return saved;
    return control.controls.map((child, i) =>
      valid(child, (raw as unknown[])[i], (saved as unknown[])[i]),
    );
  }

  return Object.fromEntries(
    Object.entries((control as FormGroup).controls).map(([key, child]) => [
      key,
      valid(child, (raw as Record<string, unknown>)[key], (saved as Record<string, unknown>)[key]),
    ]),
  );
}

/**
 * Saves a settings form as it is edited: only the changed payload keys are sent, one save at a
 * time, invalid values are held back, and a failed save puts the old values back. Call it in an
 * injection context.
 */
export function createAutoSave<TForm extends AbstractControl, TPayload extends object>(
  options: AutoSaveOptions<TForm, TPayload>,
): AutoSave {
  const { form, toPayload, save, onError, linked = [] } = options;
  const destroyRef = inject(DestroyRef);
  const pending = signal(0);

  let savedRaw = form.getRawValue();
  let baseline = toPayload(savedRaw);
  let queue = Promise.resolve();

  const flush = async (): Promise<void> => {
    if (form.errors) return;

    const raw = valid(form, form.getRawValue(), savedRaw) as ReturnType<TForm['getRawValue']>;
    const controls = (form as AbstractControl as FormGroup).controls;
    for (const group of linked) {
      if (!group.some((key) => controls[key].enabled && controls[key].invalid)) continue;
      for (const key of group) {
        (raw as Record<string, unknown>)[key] = (savedRaw as Record<string, unknown>)[key];
      }
    }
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
