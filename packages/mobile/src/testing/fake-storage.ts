import { vi } from 'vitest';
import type { PasswordStorage } from '../servers.js';
import type { PreferencesStorage } from '../store.js';

export function createFakePreferences(initial: Record<string, string> = {}) {
  const content = new Map(Object.entries(initial));
  return {
    content,
    get: vi.fn<PreferencesStorage['get']>(async ({ key }) => ({ value: content.get(key) ?? null })),
    set: vi.fn<PreferencesStorage['set']>(async ({ key, value }) => {
      content.set(key, value);
    }),
  };
}

export function createFakePasswords(initial: Record<string, string> = {}) {
  const content = new Map(Object.entries(initial));
  return {
    content,
    getItem: vi.fn<PasswordStorage['getItem']>(async (key) => content.get(key) ?? null),
    setItem: vi.fn<PasswordStorage['setItem']>(async (key, value) => {
      content.set(key, value);
    }),
    removeItem: vi.fn<PasswordStorage['removeItem']>(async (key) => {
      content.delete(key);
    }),
  };
}
