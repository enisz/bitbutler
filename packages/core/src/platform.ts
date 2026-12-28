import type { QbPollEvent, QbServerState, TorrentAddJob } from '@bitbutler/shared';

export type MultipartPart =
  | { name: string; value: string }
  | { name: string; filename: string; data: Uint8Array };

export type HttpBody =
  | { kind: 'form'; fields: Record<string, string> }
  | { kind: 'multipart'; parts: MultipartPart[] };

export interface HttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: HttpBody;
  responseType: 'text' | 'bytes';
  timeoutMs: number;
}

export interface HttpResponse {
  status: number;
  statusText: string;
  contentType: string;
  /** Every Set-Cookie value; a platform that only has them joined passes the joined string. */
  setCookies: string[];
  /** A string, or bytes when they were asked for and the status is 2xx. Never parsed JSON. */
  body: string | Uint8Array;
}

export interface ServerTarget {
  protocol: string;
  host: string;
  port: number;
  username: string;
}

export interface ConnectionInfo {
  exportAvailable: 0 | 1 | null;
  webapiVersion: string | null;
  qbVersion: string | null;
}

/** What differs between the platforms. Each one implements it and registers it at startup. */
export interface CorePlatform {
  /**
   * Resolves for every HTTP status. Rejects with a TypeError when the host cannot be reached and
   * with an error named TimeoutError after `timeoutMs`.
   */
  sendHttp(request: HttpRequest): Promise<HttpResponse>;
  servers: {
    getTarget(id: string): ServerTarget | null;
    getPassword(id: string): Promise<string>;
    getConnectionInfo(id: string): ConnectionInfo;
    setConnectionInfo(
      id: string,
      info: { exportAvailable: 0 | 1; webapiVersion: string; qbVersion: string },
    ): void;
  };
  files: {
    /** Rejects with an error whose `code` is 'ENOENT' when the file does not exist. */
    read(path: string): Promise<Uint8Array>;
    delete(path: string): Promise<void>;
  };
  events: {
    poll(event: QbPollEvent): void;
    addJob(job: TorrentAddJob): void;
    session(serverId: string, state: 'logged-in' | 'logged-out'): void;
    serverState(serverId: string, state: Partial<QbServerState> | undefined): void;
  };
}

let current: CorePlatform | null = null;

export function setCorePlatform(platform: CorePlatform): void {
  current = platform;
}

export function getCorePlatform(): CorePlatform {
  if (!current) throw new Error('The core platform is not set.');
  return current;
}
