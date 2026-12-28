import {
  type HttpBody,
  type HttpResponse,
  type MultipartPart,
  type ServerTarget,
  getCorePlatform,
} from '../platform.js';
import { refreshServerInfo } from './server-info.js';
import { clearTorrentRunCache } from './torrents.js';

// A host that drops packets never answers, so without a limit a request hangs until the OS gives up.
const REQUEST_TIMEOUT_MS = 20_000;

const cookieJar = new Map<string, string>();

export function getCookieJar(): Map<string, string> {
  return cookieJar;
}

export interface QbRequestPayload {
  id: string;
  path: string;
  method?: string;
  query?: Record<string, string | number | boolean>;
  form?: Record<string, string>;
  multipart?: MultipartPart[];
  responseType?: 'bytes';
}

export function hasCookieFor(id: string): boolean {
  return cookieJar.has(id);
}

export function logoutServer(id: string): { loggedOut: boolean } {
  cookieJar.delete(id);
  clearTorrentRunCache(id);
  getCorePlatform().events.session(id, 'logged-out');
  return { loggedOut: true };
}

const LOGIN_FAILED_MESSAGE = 'Login failed. Check username/password and WebUI settings.';

// Logs in with the stored (or supplied) credentials and refreshes the cookie jar, without touching
// the active server or the menus - so background work can recover a dead session for any server.
async function loginAndStoreCookie(
  id: string,
  runtimeUsername?: string,
  runtimePassword?: string,
): Promise<void> {
  const platform = getCorePlatform();
  const server = platform.servers.getTarget(id);
  if (!server) throw new Error('Server not found.');

  const username = runtimeUsername ?? server.username;
  const password = runtimePassword ?? (await platform.servers.getPassword(id));

  const res = await platform.sendHttp({
    url: buildBaseUrl(server) + '/api/v2/auth/login',
    method: 'POST',
    headers: { Referer: buildBaseUrl(server) },
    body: { kind: 'form', fields: { username, password } },
    responseType: 'text',
    timeoutMs: REQUEST_TIMEOUT_MS,
  });

  const text = res.body as string;
  if (!isOk(res)) {
    console.warn(`[BitButler][qbittorrent] Login failed for server ${id} (status ${res.status}).`);
    // Same shape as qbRequest's HTTP errors, so a 403 (IP ban) maps to FORBIDDEN and keeps
    // qBittorrent's readable ban message. A 401 is a wrong password, so it gets the friendly text.
    throw JSON.stringify({
      name: 'QbHttpError',
      status: res.status,
      statusText: res.statusText,
      body: res.status === 401 ? LOGIN_FAILED_MESSAGE : text,
      path: '/api/v2/auth/login',
    });
  }
  // qBittorrent before 5.0 answers wrong credentials with 200 "Fails.".
  if (res.status !== 204 && !/^Ok\./i.test(text.trim())) {
    console.warn(`[BitButler][qbittorrent] Login failed for server ${id} (status ${res.status}).`);
    throw new Error(LOGIN_FAILED_MESSAGE);
  }

  const cookie = extractSidCookie(res);
  if (!cookie) {
    console.error(
      `[BitButler][qbittorrent] Login succeeded for server ${id} but no SID cookie was returned.`,
    );
    throw new Error(
      'Login succeeded but SID cookie was not returned (check proxy/HTTPS/WebUI config).',
    );
  }

  cookieJar.set(id, cookie);
}

export async function qbRelogin(id: string): Promise<void> {
  await loginAndStoreCookie(id);
}

// Best-effort: a failed probe is logged and never fails the login. Skipped once all three values
// are stored, so a login against an already-probed server makes no extra requests.
async function probeServerInfoIfMissing(id: string): Promise<void> {
  const { exportAvailable, webapiVersion, qbVersion } =
    getCorePlatform().servers.getConnectionInfo(id);
  if (exportAvailable !== null && webapiVersion !== null && qbVersion !== null) return;
  try {
    await refreshServerInfo(id);
  } catch (err) {
    console.warn(`[BitButler][qbittorrent] Server info probe failed for server ${id}.`, err);
  }
}

export async function loginServer(
  id: string,
  username?: string,
  password?: string,
): Promise<{ loggedIn: boolean }> {
  await loginAndStoreCookie(id, username, password);
  console.info(`[BitButler][qbittorrent] Logged in to server ${id}.`);
  await probeServerInfoIfMissing(id);
  getCorePlatform().events.session(id, 'logged-in');
  return { loggedIn: true };
}

export async function qbRequest(payload: QbRequestPayload): Promise<unknown> {
  const { id, path, query, form, multipart } = payload;
  const method = String(payload.method ?? 'GET').toUpperCase();

  requireString(id, 'id');
  requireString(path, 'path');

  const platform = getCorePlatform();
  const server = platform.servers.getTarget(id);
  if (!server) throw new Error('Server not found.');

  const sid = cookieJar.get(id);
  if (!sid) throw new Error('Not logged in (missing cookie).');

  const baseUrl = buildBaseUrl(server);
  const url = new URL(baseUrl + path);

  if (query && typeof query === 'object') {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue;
      url.searchParams.set(k, String(v));
    }
  }

  let body: HttpBody | undefined;

  if (form && typeof form === 'object') {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(form)) {
      if (v === undefined || v === null) continue;
      fields[k] = String(v);
    }
    body = { kind: 'form', fields };
  } else if (multipart) {
    body = { kind: 'multipart', parts: multipart };
  }

  const res = await platform.sendHttp({
    url: url.toString(),
    method,
    headers: { Cookie: sid, Referer: baseUrl, Origin: baseUrl },
    body,
    responseType: payload.responseType === 'bytes' ? 'bytes' : 'text',
    timeoutMs: REQUEST_TIMEOUT_MS,
  });

  if (!isOk(res)) {
    console.warn(
      `[BitButler][qbittorrent] ${method} ${path} failed for server ${id} (status ${res.status}).`,
    );
    throw JSON.stringify({
      name: 'QbHttpError',
      status: res.status,
      statusText: res.statusText,
      body: res.body,
      path,
    });
  }

  const rotated = extractSidCookie(res);
  if (rotated) cookieJar.set(id, rotated);

  if (payload.responseType === 'bytes') return res.body;

  const text = res.body as string;
  if (res.contentType.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

function buildBaseUrl(server: ServerTarget): string {
  return `${server.protocol}://${server.host}:${server.port}`;
}

function isOk(res: HttpResponse): boolean {
  return res.status >= 200 && res.status < 300;
}

// A platform may hand over the Set-Cookie values joined into one string.
function extractSidCookie(res: HttpResponse): string | null {
  const setCookies = res.setCookies.flatMap((c) => c.split(/,(?=\s*(?:QBT_SID_\d+|SID)=)/g));
  return findSidInSetCookies(setCookies.map((c) => c.trim()));
}

function findSidInSetCookies(setCookies: string[]): string | null {
  for (const c of setCookies) {
    const m = String(c).match(/(^|;\s*)(QBT_SID_\d+|SID)=([^;]+)/);
    if (m) return `${m[2]}=${m[3]}`;
  }
  return null;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Field '${field}' is required.`);
  }
  return value.trim();
}
