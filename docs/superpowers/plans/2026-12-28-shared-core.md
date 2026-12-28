# Shared Core Implementation Plan (stage 1 of the Android app)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this
> plan task by task in one session, with one review of the whole branch at the end. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** The qBittorrent logic lives in a new workspace package, `@bitbutler/core`, that uses no
Electron and no Node API, and the desktop app runs on it with no change in behavior.

**Architecture:** Files move from `packages/electron/src` to `packages/core/src` with their specs.
What differs between platforms goes through one interface, `CorePlatform`, which Electron implements
in `core-platform.ts` and registers at startup. The core is compiled to `packages/core/dist` and is a
root dependency, so electron-builder packs it.

**Tech Stack:** TypeScript 6 (ESM, NodeNext), Vitest 4, ESLint 10, npm workspaces, Electron 43.

**Spec:** `docs/superpowers/specs/2026-12-28-android-app-design.md`

## Global Constraints

- Branch `409-share-the-qbittorrent-logic`; commits `#409: short description`; no Claude
  attribution anywhere; `-`, never an em dash. Add files by explicit path, never `git add -A`.
- This is a refactor. Endpoints, request headers and bodies, error codes, messages, timings, log
  texts and the database stay the same. If a moved spec needs a changed **expectation** (not a
  changed import, mock or setup), stop and find out why, except where a task lists the change.
- Move files with `git mv`, so the history follows them. Keep the existing comments.
- `packages/core/src` (specs excepted) uses no `electron`, no `node:*`, no `Buffer`, no `process`.
- Imports of the core always name the file: `@bitbutler/core/<path>.js`. There is no index file.
- `packages/app` and `packages/shared` are not changed.
- Per task run only the named specs, `npm run build:electron` and `npm run lint`. The full
  `npm test` runs once, in the last task.
- The machine is headless: do not start the Electron app. The user checks it on another machine.

## Working with the moved specs

- `vi.mock('@bitbutler/core/x.js')` in an Electron spec also replaces the module for core files that
  import it as `./x.js`.
- After `vi.resetModules()` the core is a new instance: import `setCorePlatform` again and register
  the platform again, and take `QbBridgeError` from the fresh import too (`instanceof` fails across
  instances).
- Core specs use `createFakePlatform()` (Task 2) and never Electron, SQLite or `fetch`.

## Review Focus

1. A server that never answers: the call ends after 20 s and maps to `UNREACHABLE`, an unreachable
   host too. Tests in Task 2 and Task 3.
2. A session cookie rotated by a response replaces the stored one, and a failed response leaves it.
   Test in Task 3.
3. A `.torrent` whose name holds quotes or non-ASCII characters, or whose content is binary, reaches
   the server byte for byte. Test in Task 2.
4. A second add of a source file that the queue already deleted counts as a duplicate, not as an
   error. The existing spec, kept in Task 5.
5. The packaged app starts: `@bitbutler/core` is inside `app.asar` and can be loaded from there.
   Checked in Task 7.

---

### Task 1: The package, its build and its checks

**Files:**

- Create: `packages/core/package.json`, `packages/core/tsconfig.json`,
  `packages/core/vitest.config.ts`
- Move: `packages/electron/src/qb/errors.ts`, `hashes.ts` (and `errors.spec.ts`) to
  `packages/core/src/qb/`
- Modify: root `package.json`, `package-lock.json`, `packages/electron/package.json`,
  `packages/electron/vitest.config.ts`, `eslint.config.*`, `.gitignore`,
  `.github/workflows/bitbutler-pr.yml`, `.github/workflows/release.yml`,
  `packages/electron/src/source-map-resolver.ts` (+ spec), and every Electron file that imports
  `errors.js` or `hashes.js`

**Interfaces:**

- Produces: the import form `@bitbutler/core/<path>.js`; `npm run build:core`;
  `npm run test:coverage:core`.

- [ ] **Step 1: Create the package**

`package.json` (verified on a throwaway branch):

```json
{
  "name": "@bitbutler/core",
  "version": "1.1.0",
  "private": true,
  "type": "module",
  "exports": { "./*.js": { "types": "./src/*.ts", "default": "./dist/*.js" } },
  "devDependencies": { "@bitbutler/shared": "*" },
  "scripts": {
    "build": "rimraf dist && tsc -p tsconfig.json",
    "watch": "tsc -p tsconfig.json --watch --preserveWatchOutput",
    "test": "vitest run"
  }
}
```

`tsconfig.json`: the compiler options of `packages/electron/tsconfig.json`, but with
`"lib": ["ES2022", "DOM"]` and `"types": []`; `include` `src/**/*.ts`, `exclude` `src/**/*.spec.ts`.
`vitest.config.ts`: the same as Electron's today.

- [ ] **Step 2: Move `errors` and `hashes`** and change their importers to
      `@bitbutler/core/qb/errors.js` and `@bitbutler/core/qb/hashes.js` (`vi.mock` paths and
      `await import()` calls too).

- [ ] **Step 3: Wire the package in**

- Root `package.json`:
  - `dependencies`: `"@bitbutler/core": "*"` (this is what gets it into the installer).
  - `build:core`: `npm run build --workspace=packages/core`; `build:electron` runs `build:core`
    first.
  - `electron-ts:watch`: `rimraf` both `packages/electron/dist` and `packages/core/dist`, then run
    the `watch` scripts of both packages with `concurrently`.
  - `electron-hot`: also waits for `packages/core/dist/qb/errors.js`, and nodemon also watches
    `packages/core/dist`.
  - `lint`: add `"packages/core/src/**/*.ts"`; `lint-staged`: a `packages/core/src/**/*.ts` entry
    like the others.
  - `test:coverage:core`, and `test:coverage` runs it too.
  - `build.files`: add
    `"!node_modules/@bitbutler/core/{src,coverage,tsconfig.json,vitest.config.ts}"`.
- `packages/electron/package.json`: dependency `"@bitbutler/core": "*"`.
- `packages/electron/vitest.config.ts`: specs run on the sources, without a build:

```ts
resolve: {
  alias: [
    {
      find: /^@bitbutler\/core\/(.*)\.js$/,
      replacement: fileURLToPath(new URL('../core/src/$1.ts', import.meta.url)),
    },
  ],
},
```

- `eslint.config.*`: a block for `packages/core/src/**/*.ts` like the one of `packages/shared`,
  with, outside of specs, `no-restricted-imports` for the patterns `electron` and `node:*`, and
  `no-restricted-globals` for `Buffer`, `process`, `__dirname`, `require`. Specs may use `any`, as in
  the other packages.
- `.gitignore`: `/packages/core/dist`, `/packages/core/coverage`.
- `bitbutler-pr.yml`: `packages/core/**` in the `electron` filter; the `test-electron` job also runs
  `npm run test:coverage:core` and uploads `packages/core/coverage` as `coverage-core`.
  `release.yml`: the same two steps after the Electron tests.

Run `npm install` to update the lock file.

- [ ] **Step 4: Logged locations point to the right package**

The logger maps compiled stack frames back to sources and always prefixes `packages/electron`.
Extend `PackageName` with `'core'`, and in `resolveOriginalLocation` use `'core'` whatever the
argument is when the compiled path is inside the core package. In development the path contains
`/packages/core/dist/`, in the installed app `/node_modules/@bitbutler/core/dist/`; on Windows with
backslashes. First add two failing tests to `source-map-resolver.spec.ts`, one per path form, both
expecting a file name that starts with `packages/core/src/`.

- [ ] **Step 5: Verify**

Run: `npm run build:electron && npm run lint && npm test --workspace=packages/core && npm test --workspace=packages/electron`
Expected: all exit 0. The Electron run here is the safety net for the new wiring.

Then prove that the restrictions work: put `import fs from 'node:fs';` and `Buffer.from('')` into
`packages/core/src/qb/hashes.ts`, run `npm run lint`, expect two errors, and undo it.

- [ ] **Step 6: Commit** - `#409: add the shared core package`

---

### Task 2: The platform interface and Electron's HTTP client

**Files:**

- Create: `packages/core/src/platform.ts` (+ spec), `packages/core/src/testing/fake-platform.ts`,
  `packages/electron/src/http-client.ts` (+ spec)
- Modify: `packages/core/tsconfig.json` (exclude `src/testing/**` from the build)

**Interfaces:**

- Produces, in `packages/core/src/platform.ts`:

```ts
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

export function setCorePlatform(platform: CorePlatform): void;
/** Throws `The core platform is not set.` before setCorePlatform. */
export function getCorePlatform(): CorePlatform;
```

- `createFakePlatform(): CorePlatform` with every function a `vi.fn()`; `getTarget` returns
  `{ protocol: 'http', host: 'localhost', port: 8080, username: 'admin' }`, `getPassword` resolves
  `'secret'`, `getConnectionInfo` returns three nulls.
- `sendHttp(request: HttpRequest): Promise<HttpResponse>` in `http-client.ts`.

- [ ] **Step 1: Write the failing tests**

`platform.spec.ts`: `getCorePlatform()` throws the message above before a platform is set, and
returns the same object after.

`http-client.spec.ts`, against a real `node:http` server on port 0 (no `fetch` mock), one test each:

- a form body arrives as `a=1&b=x+y` with `application/x-www-form-urlencoded`; the given `Cookie`,
  `Referer` and `Origin` headers arrive unchanged;
- a multipart body with a text part and a file part named `á.torrent` whose bytes are 0 to 255: the
  received body contains exactly these bytes and `filename="á.torrent"`, and `Content-Length` equals
  the length of the received body;
- two `Set-Cookie` headers come back as two items;
- status 403 resolves with the text body, also when bytes were asked for;
- bytes asked for with status 200 come back unchanged;
- `application/json` comes back as the raw text;
- a server that never answers, `timeoutMs: 50`: rejects with `name` `'TimeoutError'`;
- a closed port: rejects with a `TypeError`.

- [ ] **Step 2: Run them** - `npx vitest run src/platform.spec.ts` in `packages/core`,
      `npx vitest run src/http-client.spec.ts` in `packages/electron`. Expected: FAIL, modules missing.

- [ ] **Step 3: Implement.** `http-client.ts` takes over what `qbRequest` and `loginAndStoreCookie`
      in `ipc/qbittorrent.ts` do with `fetch` today: `AbortSignal.timeout(timeoutMs)`, `getSetCookie()`,
      and `form-data` for multipart (`getBuffer()`, `getHeaders()` and `Content-Length`, as `addTorrent`
      in `qb/torrent-details.ts` does now). Do not touch those callers yet.

- [ ] **Step 4: Run the specs, `npm run build:electron`, `npm run lint`.** Expected: PASS.

- [ ] **Step 5: Commit** - `#409: add the platform interface of the core`

---

### Task 3: Session, client and server info

These four files import each other, so they move together.

**Files:**

- Move to `packages/core/src/qb/` with their specs: `client.ts`, `server-info.ts`, `torrents.ts`
- Move: `packages/electron/src/ipc/qbittorrent.ts` to `packages/core/src/qb/session.ts`
- Move: `packages/electron/src/ipc/qbittorrent.spec.ts` to
  `packages/electron/src/core-platform.spec.ts`
- Create: `packages/electron/src/core-platform.ts`, `packages/core/src/qb/session.spec.ts`
- Modify: `packages/electron/src/main.ts`, `ipc/server.ts`, and the importers and mocks of the moved
  files: `configuration-apply.ts`, `menu.ts`, `tray.ts`, `ipc/export.ts`, the remaining `qb/*.ts`,
  and their specs

**Interfaces:**

- Consumes: Task 2.
- Produces, in `session.ts`: `getCookieJar()`, `hasCookieFor(id)`, `logoutServer(id)`,
  `loginServer(id, username?, password?)`, `qbRelogin(id)` as today, and

```ts
export interface QbRequestPayload {
  id: string;
  path: string;
  method?: string;
  query?: Record<string, string | number | boolean>;
  form?: Record<string, string>;
  multipart?: MultipartPart[];
  responseType?: 'bytes';
}
export async function qbRequest(payload: QbRequestPayload): Promise<unknown>;
```

The free `body` and `headers` fields are gone; `addTorrent` was their only user. Until Task 4
moves it, make `addTorrent` pass `multipart` (the change is described there).

- Produces: `electronPlatform: CorePlatform` and `installCorePlatform(): void` in
  `core-platform.ts`.

- [ ] **Step 1: Write `session.spec.ts` (failing)** with the fake platform:

- a request sends `Cookie`, `Referer` and `Origin` (`http://localhost:8080`), `timeoutMs: 20000`,
  and puts the query into the URL;
- a response with `setCookies: ['QBT_SID_8080=new; HttpOnly']` replaces the cookie in the jar; one
  joined string, `'a=1; Path=/, SID=new2; HttpOnly'`, does too;
- a 500 response with a cookie leaves the jar alone and rejects with the JSON string error that
  `errors.ts` parses (`name: 'QbHttpError'`, `status`, `statusText`, `body`, `path`);
- `application/json; charset=utf-8` is parsed, invalid JSON comes back as text, other types as text;
- `sendHttp` rejecting with a `TypeError` or a `TimeoutError` reaches the caller unchanged, and
  `toQbError` maps both to `UNREACHABLE`;
- login: `loginServer` reports `events.session('s1', 'logged-in')` after the cookie is stored;
  `qbRelogin` reports nothing;
- logout: the cookie is gone and `events.session('s1', 'logged-out')` is reported.

- [ ] **Step 2: Run it** - expected: FAIL, module missing.

- [ ] **Step 3: Move and adapt**

- `session.ts`: the database and `safeStorage` become `servers.getTarget` and `servers.getPassword`
  (asked for only when no password was given), `fetch` becomes `sendHttp`, and the `ipcMain.emit`
  and menu calls become `events.session`. Login and requests share the cookie parsing. The
  `[BitButler][qbittorrent]` log lines stay.
- `server-info.ts`: `getConnectionInfo` and `setConnectionInfo` come from the platform; the cached
  export flag is `getConnectionInfo(id).exportAvailable`. `responseType` is `'bytes'`.
- `core-platform.ts`:
  - `servers`: a prepared statement on `servers` for the target and the password, `decryptPassword`
    from the old file, and the two connection info functions of `ipc/server.ts`.
  - `files`: `fs.promises.readFile` and `unlink`.
  - `events.session`: logged in - `ipcMain.emit('server:set-active', null, id)`; logged out - emit
    it with `null` only if that server is the active one; then `rebuildMenu()` and
    `rebuildTrayMenu()` in both cases.
  - `events.poll` and `events.addJob`: send `qb:pollEvent` and `qb:torrentAddJobUpdate` to the main
    window if there is one and it is not destroyed. They are used from Task 5.
  - `events.serverState`: `observeServerState` of `qb/global-limits.ts`, which stays in Electron
    because only the tray uses it.
- `main.ts`: call `installCorePlatform()` first in the `whenReady` callback.
- Remove `getExportAvailable` from `ipc/server.ts` with its tests if nothing uses it any more.

- [ ] **Step 4: Adapt the specs**

- `core-platform.spec.ts` (the old session spec) stays an end-to-end check: real core, real
  `electronPlatform`, mocked `electron`, `db`, menu, tray and `fetch`. Change only imports, mock
  paths and the platform registration in the setups. **The expectations stay.** A response mock may
  get fields that `http-client.ts` reads, such as `statusText` or `headers`.
- `client.spec.ts`: mock `./session.js`. `server-info.spec.ts`: use the fake platform instead of the
  `ipc/server.js` mock.

- [ ] **Step 5: Verify**

Run: in `packages/core` `npx vitest run`; in `packages/electron`
`npx vitest run src/core-platform.spec.ts src/ipc src/qb src/tray.spec.ts src/menu.spec.ts src/configuration-apply.spec.ts`;
then `npm run build:electron && npm run lint`. Expected: PASS.

- [ ] **Step 6: Commit** - `#409: move the session and the client into the core`

---

### Task 4: The endpoint modules

**Files:**

- Move to `packages/core/src/qb/` with their specs: `app.ts`, `labels.ts`, `transfer.ts`,
  `torrent-details.ts`
- Modify: the importers (`tray.ts`, `qb/bridge.ts`, `qb/poller.ts`, `qb/global-limits.ts`,
  `ipc/export.ts`, `ipc/torrent-add-queue.ts`) and their specs

**Interfaces:**

- Consumes: `qbCall(serverId, input)`, with `multipart` and `responseType: 'bytes'`.
- Produces: `exportTorrentFile(serverId, hash): Promise<Uint8Array>`; every other signature stays.

- [ ] **Step 1: Change the `addTorrent` tests first.** They assert on the encoded text today; they
      now assert on the parts, with the same cases:

```ts
expect(lastCall()).toEqual({
  method: 'POST',
  path: '/api/v2/torrents/add',
  multipart: [
    { name: 'urls', value: 'magnet:a\nmagnet:b' },
    { name: 'stopped', value: 'true' },
    { name: 'paused', value: 'true' },
    { name: 'category', value: 'tv' },
  ],
});
```

`root_folder` and `contentLayout`: the same pairs, `contentLayout` first. File name cleaning: the
part's `filename` is `aX-Evil: 1.torrent`. Files from bytes and from a path: `data` holds the
bytes; the path is read through the fake platform's `files.read`. The encoded form is covered by
`http-client.spec.ts`.

- [ ] **Step 2: Run it** - `npx vitest run src/qb/torrent-details.spec.ts` in `packages/core`.
      Expected: FAIL.

- [ ] **Step 3: Move and adapt.** `addTorrent` builds `MultipartPart[]` in the order it appends
      today and drops `form-data`; `Buffer.from(bytes)` becomes `Uint8Array.from(bytes)`. In
      `ipc/export.ts` wrap the exported file in `Buffer.from(...)` where the archive needs a `Buffer`.

- [ ] **Step 4: Verify** - core: `npx vitest run`; Electron:
      `npx vitest run src/ipc src/qb src/tray.spec.ts src/core-platform.spec.ts`; `npm run build:electron`;
      `npm run lint`. Expected: PASS.

- [ ] **Step 5: Commit** - `#409: move the endpoint modules into the core`

---

### Task 5: The poller, the add queue, the dispatcher and the torrent parser

**Files:**

- Move to `packages/core/src/qb/` with their specs: `poller.ts`, `contract.spec.ts`
- Move: `ipc/torrent-add-queue.ts` (+ spec) to `packages/core/src/qb/add-queue.ts`
- Move: the handler map and `dispatch` of `qb/bridge.ts` (+ spec) to
  `packages/core/src/qb/dispatch.ts`
- Move: `parse-torrent.d.ts` and `parseTorrentBufferToDraft` (+ its tests) to `packages/core/src/`
  and `packages/core/src/torrents/parse-torrent.ts`
- Keep in Electron: `qb/bridge.ts` (IPC registration), `ipc/torrent-add-queue.ts` (IPC
  registration), `torrents/parse-torrent.ts` (`draftFromPathBuffer` only), `qb/global-limits.ts`

**Interfaces:**

- Produces:

```ts
// qb/dispatch.ts
export const qbHandlers: QbHandlers;
export async function dispatchQbCall(method: unknown, args: unknown): Promise<IpcResult<unknown>>;
// qb/add-queue.ts
export function enqueueTorrentAdd(payload: TorrentAddJobPayload): { jobId: string };
export function listTorrentAddJobs(): TorrentAddJob[];
export function retryTorrentAddJob(jobId: string): void;
export function dismissTorrentAddJob(jobId: string): void;
// torrents/parse-torrent.ts
export async function parseTorrentBufferToDraft(
  buffer: Uint8Array,
  meta: { source: TorrentDraftSource; originalPath: string | null; originalName: string | null },
): Promise<TorrentDraft>;
```

- [ ] **Step 1: Move the specs and point them at the new names; run them.** Expected: FAIL, modules
      missing. `poller.spec.ts` reads events from `events.poll` and the limits from
      `events.serverState`; `add-queue.spec.ts` reads updates from `events.addJob` (a snapshot of each,
      as now) and deletions from `files.delete`. The poller's "destroyed window" test moves to
      `core-platform.spec.ts`: neither `events.poll` nor `events.addJob` sends to a destroyed window.

- [ ] **Step 2: Move and adapt the sources**

- `poller.ts`: `emit` becomes `events.poll`; `observeServerState` becomes `events.serverState`,
  still called before the `maindata` event.
- `add-queue.ts`: `crypto.randomUUID()` (the global), `files.delete`, `events.addJob`; the `ENOENT`
  check uses `(error as { code?: string } | null)?.code`.
- `parse-torrent.ts`: the first line is `/// <reference path="../parse-torrent.d.ts" />`. Without it
  Electron's build fails with TS7016, because it compiles against the core's sources.
- `dependencies` of `packages/core/package.json`: `parse-torrent`, same range as in the root, where
  it also stays. Run `npm install`.
- The IPC files keep the channel names: `qb:call`, `qb:enqueueTorrentAdd`,
  `qb:listTorrentAddJobs`, `qb:retryTorrentAddJob`, `qb:dismissTorrentAddJob`. Give each a small spec
  that every channel calls its core function with the arguments and returns the result.

- [ ] **Step 3: Verify** - core: `npx vitest run`; Electron:
      `npx vitest run src/ipc src/qb src/torrents src/core-platform.spec.ts`; `npm run build:electron`;
      `npm run lint`. Expected: PASS.

- [ ] **Step 4: Commit** - `#409: move the poller, the add queue and the torrent parser into the core`

---

### Task 6: The rules for servers and configuration files

The SQL stays in Electron; the rules move.

**Files:**

- Move: `packages/electron/src/server-validation.ts` to `packages/core/src/server-validation.ts`
- Create: `packages/core/src/servers.ts` (+ spec)
- Move: `packages/electron/src/configuration.ts` to `packages/core/src/configuration.ts` (+ spec for
  the parts without a database)
- Modify: `packages/electron/src/ipc/server.ts`, `configuration-apply.ts`, `ipc/configuration.ts`
- Create: `packages/electron/src/configuration-store.ts`: reads the rows and calls the core. The
  existing `configuration.spec.ts` follows it as `configuration-store.spec.ts`.

**Interfaces:**

- Produces:

```ts
// servers.ts - passwords stay plain here; encrypting them is the platform's job
export function normalizeNewServer(input: unknown): NewServer & { id?: string };
export type ServerChanges = Partial<Omit<NewServer, 'password'>> & { password?: string | null };
/** `password` is there only if the input has one; empty becomes null. */
export function normalizeServerChanges(input: Record<string, unknown>): ServerChanges;
/** True when host, port, protocol or useHttps is among the changes. */
export function changesConnection(input: Record<string, unknown>): boolean;

// configuration.ts
export const BBC_VERSION = 1;
export type ConfigurationServer = Omit<BbcServer, 'settings'>;
export function buildConfiguration(
  servers: ConfigurationServer[],
  settings: { id: string; json: string }[],
): BbcFile;
export function parseConfiguration(raw: string): BbcFile;
export function describeConfiguration(file: BbcFile, localServerIds: string[]): BbcMetadata;

export interface ImportPlan {
  settings: { id: string; json: string }[];
  /** Clear the flag of the local servers first: one of the imported ones logs in automatically. */
  clearAutoLogin: boolean;
  servers: {
    server: ConfigurationServer;
    exists: boolean;
    /** Points somewhere else now: drop its credentials, connection info and session. */
    resetConnection: boolean;
  }[];
}
export function planImport(
  file: BbcFile,
  selection: { applySettings: boolean; serverIds: string[]; platform?: AppPlatform },
  local: Map<string, { host: string; port: number; protocol: string }>,
): ImportPlan;

// electron: configuration-store.ts
export function readConfigurationFromDb(): BbcFile;
export function describeForDb(file: BbcFile): BbcMetadata;
```

- [ ] **Step 1: Write the failing core specs**

`servers.spec.ts`: `useHttps: true` gives `https`; a missing name throws
`Field 'name' is required.`; a host with `://` throws; port 0 and 65536 throw; `autoLogin` is
accepted for `auto_login`; changes without a password have no `password` key; `password: ''` gives
`null`; `changesConnection({ name: 'x' })` is false and `({ useHttps: true })` is true.

`configuration.spec.ts`: the parse tests move here from the Electron spec unchanged. `planImport`:

- an unknown server ID throws `Server x is not in the file.`;
- two selected servers with `auto_login`: only the first in file order keeps it, and
  `clearAutoLogin` is true;
- a changed host gives `resetConnection: true`, an unchanged one and a new server `false`;
- platform `mobile` leaves `startup` out of `GeneralSettingsService` and `pathMappings` out of
  `ServerSettingsService`; `desktop` and no platform keep them;
- server settings get the ID `<Service>.<serverId>`; without `applySettings` the general ones are
  left out.

- [ ] **Step 2: Run them** - expected: FAIL.

- [ ] **Step 3: Implement.** `applyConfiguration` in Electron keeps its signature: it reads the
      local servers, calls `planImport`, writes the plan in one transaction with its existing
      statements, then drops the cookies and rebuilds the menu. `ipc/server.ts` encrypts what the core
      normalized; `toUserDbError` stays there.

- [ ] **Step 4: Verify.** `ipc/server.spec.ts` and `configuration-apply.spec.ts` pass with changed
      imports and mocks only: they prove that the stored data is the same. Run core `npx vitest run`;
      Electron `npx vitest run src/ipc src/configuration-apply.spec.ts src/configuration-store.spec.ts`;
      `npm run build:electron`; `npm run lint`. Expected: PASS.

- [ ] **Step 5: Commit** - `#409: move the server and configuration rules into the core`

---

### Task 7: Documentation and the final check

**Files:**

- Modify: `CLAUDE.md`, `packages/app/src/app/services/platform.service.ts` only if a comment names a
  moved file (this is the one allowed change in `packages/app`)

- [ ] **Step 1: Update `CLAUDE.md`**: the package table (`@bitbutler/core`, `packages/core/`,
      "qBittorrent logic shared by the platforms"), the process diagram, and every path that moved
      (`grep -n "packages/electron/src/qb\|ipc/qbittorrent" CLAUDE.md`). Add in a few lines what
      `CorePlatform` is and that the core uses no Electron and no Node API. Look for moved paths in
      comments too: `grep -rnE "ipc/qbittorrent|electron/src/qb" packages .github scripts`.

- [ ] **Step 2: Full check**

Run: `npm run lint && npm test && npm run build:ui`
Expected: exit 0. Compare the number of tests with `main`: no test may have disappeared without a
reason written into the commit or the final report.

- [ ] **Step 3: The packaged app contains the core**

```bash
npx electron-builder --linux dir
npx asar list dist-electron/linux-unpacked/resources/app.asar | grep "^/node_modules/@bitbutler"
```

Expected: `core/package.json` and the `core/dist` files, no `core/src`. Then load it from the
archive without a display:

```bash
cat > /tmp/load-core.mjs <<'EOF'
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(pathToFileURL(`${process.argv[2]}/packages/electron/dist/main.js`));
const file = require.resolve('@bitbutler/core/qb/dispatch.js');
console.log(Object.keys(await import(pathToFileURL(file).href)));
EOF
ELECTRON_RUN_AS_NODE=1 dist-electron/linux-unpacked/BitButler /tmp/load-core.mjs \
  "$PWD/dist-electron/linux-unpacked/resources/app.asar"
```

Expected: `[ 'dispatchQbCall', 'qbHandlers' ]`. If the executable has another name, look in
`dist-electron/linux-unpacked`.

- [ ] **Step 4: Commit** - `#409: describe the shared core in the docs`, then run the review of the
      whole branch and fix what it finds.

- [ ] **Step 5: Push the branch and report. Do not open a PR yet.** The user first tries the desktop
      app on another machine: login, wrong password, torrent list, adding a torrent from a file and from
      a magnet link, stop and start, the tray's limits, exporting and importing torrents and the
      configuration, a server that goes offline and comes back. `docs/` is removed in its own commit
      (`#409: removed spec and plan`) before the PR; the design is needed again for stage 2, so name the
      last commit that contains it in the report.
