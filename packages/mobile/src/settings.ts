import type { BitButlerAPI } from '@bitbutler/shared';
import type { MobileStore } from './store.js';

export function createSettings(store: MobileStore): BitButlerAPI['settings'] {
  return {
    async get(payload) {
      const id = normalizeId(payload?.id);
      const { settings } = store.data;
      if (!Object.hasOwn(settings, id)) return null;
      try {
        return JSON.parse(settings[id]) as unknown;
      } catch {
        return null;
      }
    },
    async upsert(payload) {
      const id = normalizeId(payload?.id);
      await store.update((data) => {
        data.settings[id] = JSON.stringify(payload.value ?? null);
      });
      return { ok: true };
    },
    async delete(payload) {
      const id = normalizeId(payload?.id);
      await store.update((data) => {
        delete data.settings[id];
      });
      return { ok: true };
    },
  };
}

function normalizeId(id: unknown): string {
  const value = String(id ?? '').trim();
  if (!value) throw new Error('settings: id is required');
  return value;
}
