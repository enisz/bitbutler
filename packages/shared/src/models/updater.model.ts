/** How this build gets a new version. `store` is reserved for Android/Play, not produced yet. */
export type UpdateMode = 'self' | 'download' | 'store' | 'none';

export type InstallKind =
  | 'nsis'
  | 'portable'
  | 'zip'
  | 'appimage'
  | 'deb'
  | 'rpm'
  | 'snap'
  | 'apk'
  | 'archive'
  | 'development'
  | 'unknown';

export interface UpdateCapability {
  mode: UpdateMode;
  installKind: InstallKind;
}

export type UpdaterEvent =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'downloading'; percent: number; transferred: number; total: number }
  | { status: 'downloaded' }
  | { status: 'error'; message: string };
