// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pickFile } from './file-picker.js';

function openPicker() {
  const picked = pickFile(document);
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  return { picked, input };
}

describe('pickFile', () => {
  it('returns the chosen file', async () => {
    const { picked, input } = openPicker();
    expect(input.accept).toBe('');
    Object.defineProperty(input, 'files', { value: [new File(['abc'], 'my.bbc')] });
    input.dispatchEvent(new Event('change'));
    const file = await picked;
    expect(file?.name).toBe('my.bbc');
    expect([...file!.data]).toEqual([97, 98, 99]);
    expect(document.querySelector('input')).toBeNull();
  });

  it('returns nothing when it is closed', async () => {
    const { picked, input } = openPicker();
    input.dispatchEvent(new Event('cancel'));
    expect(await picked).toBeUndefined();
    expect(document.querySelector('input')).toBeNull();
  });
});
