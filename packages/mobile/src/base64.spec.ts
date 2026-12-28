import { expect, it } from 'vitest';
import { fromBase64, toBase64 } from './base64.js';

it('round-trips every byte value', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  expect(fromBase64(toBase64(bytes))).toEqual(bytes);
});

it('encodes a large file', () => {
  const bytes = new Uint8Array(3_000_000).fill(65);
  expect(fromBase64(toBase64(bytes)).length).toBe(3_000_000);
});

it('accepts the line breaks of the Android encoder', () => {
  expect(fromBase64('AAEC\nAwQF\n')).toEqual(Uint8Array.of(0, 1, 2, 3, 4, 5));
});
