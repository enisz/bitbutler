import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileStore } from './store.js';
import { createFakePreferences } from './testing/fake-storage.js';

const EMPTY = { version: 1, servers: [], settings: {} };

describe('MobileStore', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts empty', async () => {
    expect((await MobileStore.open(createFakePreferences())).data).toEqual(EMPTY);
  });

  it('reads what was stored', async () => {
    const preferences = createFakePreferences();
    const store = await MobileStore.open(preferences);
    await store.update((data) => {
      data.settings['a'] = '1';
    });
    expect((await MobileStore.open(preferences)).data.settings).toEqual({ a: '1' });
  });

  it('changes memory at once', async () => {
    const store = await MobileStore.open(createFakePreferences());
    const written = store.update((data) => {
      data.settings['a'] = '1';
    });
    expect(store.data.settings).toEqual({ a: '1' });
    await written;
  });

  it('writes in order', async () => {
    const preferences = createFakePreferences();
    const store = await MobileStore.open(preferences);
    preferences.set.mockImplementationOnce(async ({ key, value }) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      preferences.content.set(key, value);
    });
    await Promise.all([
      store.update((data) => {
        data.settings['a'] = '1';
      }),
      store.update((data) => {
        data.settings['b'] = '2';
      }),
    ]);
    expect((await MobileStore.open(preferences)).data.settings).toEqual({ a: '1', b: '2' });
  });

  it('a failed write rejects, and the next one still runs', async () => {
    const preferences = createFakePreferences();
    const store = await MobileStore.open(preferences);
    preferences.set.mockRejectedValueOnce(new Error('full'));
    const change = (key: string) =>
      store.update((data) => {
        data.settings[key] = '1';
      });
    await expect(change('a')).rejects.toThrow('full');
    expect(store.data).toEqual(EMPTY);
    await change('b');
    expect((await MobileStore.open(preferences)).data.settings).toEqual({ b: '1' });
  });

  describe('a failed write with a newer change on top', () => {
    async function twoChanges(failures: number) {
      const preferences = createFakePreferences();
      const store = await MobileStore.open(preferences);
      for (let i = 0; i < failures; i++) preferences.set.mockRejectedValueOnce(new Error('full'));
      const results = await Promise.allSettled(
        ['a', 'b'].map((key) =>
          store.update((data) => {
            data.settings[key] = '1';
          }),
        ),
      );
      return { preferences, store, results: results.map((result) => result.status) };
    }

    it('succeeds when the newer write stores both', async () => {
      const { preferences, store, results } = await twoChanges(1);
      expect(results).toEqual(['fulfilled', 'fulfilled']);
      expect(store.data.settings).toEqual({ a: '1', b: '1' });
      expect((await MobileStore.open(preferences)).data).toEqual(store.data);
    });

    it('takes both back when the newer write fails too', async () => {
      const { store, results } = await twoChanges(2);
      expect(results).toEqual(['rejected', 'rejected']);
      expect(store.data).toEqual(EMPTY);
    });
  });

  it('a change that throws leaves the data as it was', async () => {
    const preferences = createFakePreferences();
    const store = await MobileStore.open(preferences);
    await expect(
      store.update((data) => {
        data.settings['a'] = '1';
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(store.data).toEqual(EMPTY);
    expect(preferences.set).not.toHaveBeenCalled();
  });

  it.each(['{broken', 'null', '{"servers":{}}'])('keeps unreadable data: %s', async (text) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const preferences = createFakePreferences({ database: text });
    const store = await MobileStore.open(preferences);
    expect(store.data).toEqual(EMPTY);
    expect(preferences.content.get('database.unreadable')).toBe(text);
    expect(log).toHaveBeenCalled();
  });
});
