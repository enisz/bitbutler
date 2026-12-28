import type { Directory, FilesystemPlugin } from '@capacitor/filesystem';
import type { SharePlugin } from '@capacitor/share';
import { toBase64 } from './base64.js';

export type FileStorage = Pick<FilesystemPlugin, 'writeFile' | 'rmdir' | 'readFile' | 'deleteFile'>;
export type ShareSheet = Pick<SharePlugin, 'share'>;

export type ShareFiles = (items: { name: string; data: Uint8Array }[]) => Promise<boolean>;

const FOLDER = 'share';
// The value of Directory.Cache; importing the enum would load the plugin.
const CACHE = 'CACHE' as Directory.Cache;

/** True for the Filesystem plugin's "file does not exist". */
export function isMissingFile(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'OS-PLUG-FILE-0008';
}

/** Writes the files to the cache folder and opens the share sheet. False when it was closed. */
export function createFileSharing(files: FileStorage, sheet: ShareSheet): ShareFiles {
  return async (items) => {
    // The receiving app may still read the files after the sheet closed, so they are only removed
    // before the next share.
    await files.rmdir({ path: FOLDER, directory: CACHE, recursive: true }).catch((error) => {
      if (!isMissingFile(error)) throw error;
    });

    const uris: string[] = [];
    for (const { name, data } of items) {
      const { uri } = await files.writeFile({
        path: `${FOLDER}/${name}`,
        data: toBase64(data),
        directory: CACHE,
        recursive: true,
      });
      uris.push(uri);
    }

    try {
      await sheet.share({ files: uris });
      return true;
    } catch (error) {
      if ((error as Error | null)?.message === 'Share canceled') return false;
      throw error;
    }
  };
}
