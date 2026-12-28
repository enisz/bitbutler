import { vi } from 'vitest';
import type { FileStorage, ShareSheet } from '../shared-files.js';

/** A cache folder in memory: base64 text by path. */
export function createFakeFiles() {
  const content = new Map<string, string>();
  const missing = () => Object.assign(new Error('does not exist'), { code: 'OS-PLUG-FILE-0008' });
  return {
    content,
    writeFile: vi.fn<FileStorage['writeFile']>(async ({ path, data }) => {
      content.set(path, data as string);
      return { uri: `file:///cache/${path}` };
    }),
    rmdir: vi.fn<FileStorage['rmdir']>(async ({ path }) => {
      const inside = [...content.keys()].filter((key) => key.startsWith(`${path}/`));
      if (inside.length === 0) throw missing();
      for (const key of inside) content.delete(key);
    }),
    readFile: vi.fn<FileStorage['readFile']>(async ({ path }) => {
      const data = content.get(path);
      if (data === undefined) throw missing();
      return { data };
    }),
    deleteFile: vi.fn<FileStorage['deleteFile']>(async ({ path }) => {
      if (!content.delete(path)) throw missing();
    }),
  };
}

export function createFakeShareSheet() {
  return { share: vi.fn<ShareSheet['share']>(async () => ({ activityType: 'mail' })) };
}
