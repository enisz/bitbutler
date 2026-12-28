import { describe, expect, it } from 'vitest';
import { createSettings } from './settings.js';
import { MobileStore } from './store.js';
import { createFakePreferences } from './testing/fake-storage.js';

async function setup(settings: Record<string, string> = {}) {
  const preferences = createFakePreferences({
    database: JSON.stringify({ version: 1, servers: [], settings }),
  });
  return { preferences, settings: createSettings(await MobileStore.open(preferences)) };
}

describe('createSettings', () => {
  it('returns null for a missing or unreadable entry', async () => {
    const { settings } = await setup({ bad: '{' });
    expect(await settings.get({ id: 'missing' })).toBeNull();
    expect(await settings.get({ id: 'bad' })).toBeNull();
    expect(await settings.get({ id: 'constructor' })).toBeNull();
  });

  it('returns an equal value that is not the same object', async () => {
    const { settings } = await setup();
    const value = { a: [1] };
    expect(await settings.upsert({ id: 'x', value })).toEqual({ ok: true });
    const read = await settings.get({ id: 'x' });
    expect(read).toEqual(value);
    expect(read).not.toBe(value);
  });

  it('stores null without a value', async () => {
    const { settings, preferences } = await setup();
    await settings.upsert({ id: 'x', value: undefined });
    expect(JSON.parse(preferences.content.get('database')!).settings).toEqual({ x: 'null' });
  });

  it('deletes', async () => {
    const { settings } = await setup({ x: '1' });
    expect(await settings.delete({ id: 'x' })).toEqual({ ok: true });
    expect(await settings.get({ id: 'x' })).toBeNull();
  });

  it('needs an id', async () => {
    const { settings } = await setup();
    await expect(settings.get({ id: ' ' })).rejects.toThrow('settings: id is required');
    await expect(settings.upsert({ id: '', value: 1 })).rejects.toThrow('id is required');
    await expect(settings.delete({ id: '' })).rejects.toThrow('id is required');
  });

  it('keeps the last of two quick changes', async () => {
    const { settings, preferences } = await setup();
    await Promise.all([
      settings.upsert({ id: 'x', value: 1 }),
      settings.upsert({ id: 'x', value: 2 }),
    ]);
    const reopened = createSettings(await MobileStore.open(preferences));
    expect(await reopened.get({ id: 'x' })).toBe(2);
  });
});
