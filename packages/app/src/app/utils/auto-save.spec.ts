import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { AutoSave, createAutoSave } from './auto-save';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('createAutoSave', () => {
  const makeForm = () =>
    new FormGroup({
      name: new FormControl('a', { nonNullable: true, validators: Validators.required }),
      nested: new FormGroup({ on: new FormControl(false, { nonNullable: true }) }),
      tags: new FormControl<string[]>(['x'], { nonNullable: true }),
    });

  let form: ReturnType<typeof makeForm>;
  let save: ReturnType<typeof vi.fn<(changed: object) => Promise<void>>>;
  let onError: ReturnType<typeof vi.fn<(error: unknown) => void>>;
  let autoSave: AutoSave;

  beforeEach(() => {
    form = makeForm();
    save = vi.fn<(changed: object) => Promise<void>>().mockResolvedValue(undefined);
    onError = vi.fn<(error: unknown) => void>();
    autoSave = TestBed.runInInjectionContext(() =>
      createAutoSave({
        form,
        toPayload: (raw) => ({ name: raw.name, on: raw.nested?.on, tags: raw.tags }),
        save,
        onError,
      }),
    );
  });

  it('sends only the changed keys', async () => {
    form.controls.nested.controls.on.setValue(true);
    await flush();
    expect(save).toHaveBeenCalledWith({ on: true });
  });

  it('compares arrays by value', async () => {
    form.controls.tags.setValue(['x']);
    await flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('does not send while invalid', async () => {
    form.controls.name.setValue('');
    await flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('queues saves in order', async () => {
    let finishFirst!: () => void;
    save.mockReturnValueOnce(new Promise<void>((resolve) => (finishFirst = resolve)));

    form.controls.name.setValue('b');
    await flush();
    form.controls.nested.controls.on.setValue(true);
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(autoSave.saving()).toBe(true);

    finishFirst();
    await flush();
    expect(save.mock.calls).toEqual([[{ name: 'b' }], [{ on: true }]]);
    expect(autoSave.saving()).toBe(false);
  });

  it('reverts the form and calls onError on failure', async () => {
    const error = new Error('nope');
    save.mockRejectedValueOnce(error);

    form.controls.name.setValue('b');
    await flush();

    expect(form.controls.name.value).toBe('a');
    expect(onError).toHaveBeenCalledWith(error);
  });

  it('keeps a later edit when an earlier save fails', async () => {
    let failFirst!: (e: Error) => void;
    save.mockReturnValueOnce(new Promise<void>((_, reject) => (failFirst = reject)));

    form.controls.name.setValue('b');
    await flush();
    form.controls.nested.controls.on.setValue(true);
    failFirst(new Error('nope'));
    await flush();

    expect(form.getRawValue()).toEqual({ name: 'a', nested: { on: true }, tags: ['x'] });
    expect(save.mock.calls[1]).toEqual([{ on: true }]);
  });

  it('continues saving after a failure', async () => {
    save.mockRejectedValueOnce(new Error('nope'));
    form.controls.name.setValue('b');
    await flush();
    form.controls.name.setValue('c');
    await flush();
    expect(save).toHaveBeenLastCalledWith({ name: 'c' });
  });

  it('reset makes the current value the baseline', async () => {
    form.controls.name.setValue('loaded', { emitEvent: false });
    autoSave.reset();
    form.controls.name.setValue('loaded');
    await flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves the other changes while one field is invalid', async () => {
    form.controls.name.setValue('');
    form.controls.nested.controls.on.setValue(true);
    await flush();
    expect(save.mock.calls).toEqual([[{ on: true }]]);
    expect(form.controls.name.value).toBe('');
  });

  it('holds linked controls back together', async () => {
    const linked = new FormGroup({
      enabled: new FormControl(false, { nonNullable: true }),
      path: new FormControl('', { nonNullable: true, validators: Validators.required }),
      other: new FormControl(false, { nonNullable: true }),
    });
    TestBed.runInInjectionContext(() =>
      createAutoSave({
        form: linked,
        toPayload: (raw) => ({ ...raw }),
        save,
        onError,
        linked: [['enabled', 'path']],
      }),
    );

    linked.controls.enabled.setValue(true);
    linked.controls.other.setValue(true);
    await flush();
    expect(save.mock.calls).toEqual([[{ other: true }]]);

    linked.controls.path.setValue('/tmp');
    await flush();
    expect(save.mock.calls[1]).toEqual([{ enabled: true, path: '/tmp' }]);
  });
});
