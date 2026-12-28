# Mobile Layer Implementation Plan (stage 2 of the Android app)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this
> plan task by task in one session, with one review of the whole branch at the end. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new workspace package, `@bitbutler/mobile`, implements `window.bitbutler` with Capacitor
plugins on top of `@bitbutler/core`, and a mobile build of the Angular app installs it before it
starts.

**Architecture:** Every part takes its Capacitor plugins as parameters, so specs use fakes. The HTTP
adapter, the store and the event hubs form the `CorePlatform`; `bridge.ts` puts them together into a
`BitButlerAPI`. The app calls `installBridge()`, a file the `mobile` Angular configuration replaces.

**Tech Stack:** TypeScript 6 (ESM, NodeNext), Capacitor 9, Vitest 4, ESLint 10, Angular 22, npm
workspaces.

**Spec:** `docs/superpowers/specs/2026-12-28-android-app-design.md`, above all "The mobile layer"

## Global Constraints

- Branch `412-add-the-mobile-layer`; commits `#412: short description`; no Claude attribution
  anywhere; `-`, never an em dash. Add files by explicit path, never `git add -A`.
- The desktop app does not change: neither its behavior nor its bundle (no Capacitor code in it).
- `packages/mobile/src` uses no `electron`, no `node:*`, no `Buffer`, no `process`. Specs may.
- Imports of the core name the file: `@bitbutler/core/<path>.js`.
- A rule that the core or the Electron side already has is not written a second time: use the core,
  or move it there (Task 5 does).
- Only `packages/mobile/src/index.ts` imports a plugin's runtime value. Other files import types.
- Versions: `@capacitor/core` ^9.2.1, `@capacitor/app` ^9.0.3, `@capacitor/browser` ^9.0.3,
  `@capacitor/filesystem` ^9.0.0, `@capacitor/preferences` ^9.0.3, `@capacitor/share` ^9.0.3,
  `@aparajita/capacitor-secure-storage` ^9.0.0.
- No Android project, no `capacitor.config`, no `@capacitor/cli` or `@capacitor/android`: stage 3.
- Per task run only the named specs and `npm run lint`. The full `npm test` runs once, in Task 8.
- The machine is headless: do not start the Electron app.

## Review Focus

1. The interface keeps a job or event object while the core goes on changing its own: the object the
   interface got must not change, and changing it must not reach the core. Tests in Tasks 2 and 6.
2. Stored data that cannot be read as JSON: the app starts with empty data and the unreadable text
   is kept, not overwritten. Test in Task 3.
3. A `.torrent` whose name has accents or quotes reaches the server byte for byte. Test in Task 2.
4. The user closes the file picker or the share sheet: nothing happens, no error toast. Tests in
   Tasks 4 and 5.
5. Two quick changes in a row (auto-saved settings): the last one is what is stored. Test in Task 3.

---

### Task 1: The package and its checks

**Files:**

- Create: `packages/mobile/package.json`, `tsconfig.json`, `vitest.config.ts`, `src/base64.ts`,
  `src/base64.spec.ts`
- Modify: root `package.json`, `package-lock.json`, `eslint.config.*`, `.gitignore`,
  `.github/workflows/bitbutler-pr.yml`, `.github/workflows/release.yml`

**Interfaces:**

- Produces: `toBase64(bytes: Uint8Array): string`, `fromBase64(text: string): Uint8Array`;
  `npm run test:coverage:mobile`

- [ ] **Step 1: Create the package.** `package.json`: name `@bitbutler/mobile`, the version of
      `packages/core`, private, `type: module`, `"exports": { ".": "./src/index.ts" }` (sources, no
      `dist`), scripts `test: vitest run` and `typecheck: tsc -p tsconfig.json --noEmit`,
      `devDependencies` `@bitbutler/shared: *`, `dependencies` `@bitbutler/core: *`, the plugins from the
      Global Constraints and `"path": "npm:path-browserify@^1.0.1"`. The last one is needed because
      `parse-torrent` imports `path`, and the browser bundle has none. Copy `tsconfig.json` from
      `packages/core` (it has the DOM lib) and `vitest.config.ts` from `packages/electron` (it has the
      alias that resolves the core to its sources). Then `npm install`.

- [ ] **Step 2: Write the failing test** `base64.spec.ts`:

```ts
it('round-trips every byte value', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  expect(fromBase64(toBase64(bytes))).toEqual(bytes);
});
it('encodes a large file', () => {
  const bytes = new Uint8Array(3_000_000).fill(65);
  expect(fromBase64(toBase64(bytes)).length).toBe(3_000_000);
});
it('accepts the line breaks of the Android encoder', () => {
  expect(fromBase64('AAEC\nAwQF\n')).toEqual(Uint8Array.of(0, 1, 2, 3, 4, 5));
});
```

- [ ] **Step 3: Run it** - `cd packages/mobile && npx vitest run`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement** with `btoa`/`atob`; build the binary string in chunks of 0x8000
      bytes, since `String.fromCharCode(...bytes)` overflows the stack on a large file.
- [ ] **Step 5: Wire the checks**, each next to the entry that `packages/core` already has: root
      `lint`, `lint-staged`, `test:coverage:mobile` and its call in `test:coverage`; the three ESLint
      blocks of the core (add the mobile globs to them instead of copying); `/packages/mobile/coverage`
      in `.gitignore`; `packages/mobile/**` in the `electron` path filter; a `test:coverage:mobile` step
      with its artifact in both workflows.
- [ ] **Step 6: Run** `npx vitest run`, `npm run typecheck` (both in `packages/mobile`) and
      `npm run lint`. Expected: PASS, 3 tests.
- [ ] **Step 7: Commit** - `#412: add the mobile package`

---

### Task 2: HTTP adapter and events

**Files:**

- Create: `packages/mobile/src/http-client.ts`, `src/event-hub.ts`,
  `src/testing/native-http.ts`, and a spec for the first two

**Interfaces:**

- Consumes: `CorePlatform`, `HttpRequest`, `HttpResponse` from `@bitbutler/core/platform.js`
- Produces:
  - `type NativeHttp = Pick<CapacitorHttpPlugin, 'request'>`
  - `createSendHttp(http: NativeHttp): CorePlatform['sendHttp']`
  - `createEventHub<T>(name: string): { emit(value: T): void; subscribe(handler: (value: T) => void): () => void }`
  - `createNativeHttp(handler: (options: HttpOptions) => ServerReply | Promise<ServerReply>): NativeHttp`
    with `ServerReply = { status: number; headers?: [string, string][]; body?: string | Uint8Array }`.
    It turns a reply into what the Android side returns, by the table in the spec: JSON parsed, from
    400 up text, otherwise base64 with a `\n` after every 76 characters, repeated headers joined with
    `", "`.

- [ ] **Step 1: Write the failing tests** `http-client.spec.ts`, using `createNativeHttp`:
  - `returns text as it came`: `text/plain; charset=UTF-8`, body `"v5.1.0 - ő\n"` comes back
    equal, line break included.
  - `turns parsed JSON back into text`: `application/json`, body `{"a":[1,2.5,"x"],"b":null}`;
    `JSON.parse(res.body)` equals it, and `typeof res.body` is `'string'`. The same with status 409.
  - `returns bytes when asked for`: `application/x-bittorrent`, bytes 0-255, `responseType: 'bytes'`;
    `res.body` equals the `Uint8Array`.
  - `returns the text of an error for a bytes request`: status 404, body `Not Found`; the body is the
    string `Not Found`.
  - `finds headers in any letter case`: `content-type` and `SET-COOKIE` fill `contentType` and
    `setCookies`; two cookies give one joined string; no cookie gives `[]`.
  - `sends a form`: fields `{ username: 'a&b', password: 'ő =' }`; `options.data` equals
    `new URLSearchParams(fields).toString()`, `Content-Type` is
    `application/x-www-form-urlencoded`, and the request's own headers are kept.
  - `sends multipart byte for byte`: parts `{ name: 'savepath', value: '/ő' }` and
    `{ name: 'torrents', filename: 'á "b".torrent', data: bytes 0-255 }`. `options.dataType` is
    `'file'`; parse the decoded body with
    `new Response(body, { headers: { 'Content-Type': options.headers['Content-Type'] } }).formData()`
    and compare the value, the file name and the bytes.
  - `sends no body and no Content-Type for a GET`.
  - `rejects with a TypeError when the host cannot be reached`: the plugin rejects with
    `Object.assign(new Error('Failed to connect'), { code: 'ConnectException' })`; the error is a
    `TypeError` with that message.
  - `rejects with a TimeoutError`: once for `code: 'SocketTimeoutException'`, once with fake timers
    for a request that never settles after `timeoutMs`. `error.name` is `'TimeoutError'`.
- [ ] **Step 2: Write the failing tests** `event-hub.spec.ts`:
  - `delivers a copy after the current call`: emit an object, change it right after; the handler has
    not run yet, and after `await Promise.resolve()` it got the original values.
  - `gives every subscriber its own copy`.
  - `a throwing handler does not stop the others`: the error is logged with the hub's name.
  - `an unsubscribed handler is not called`, even if it unsubscribed between emit and delivery.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement both.** The request always asks for `responseType: 'arraybuffer'`, sets
      `connectTimeout` and `readTimeout` to `timeoutMs` and races against its own timer, which is cleared
      when the request settles. In multipart file names escape `"`, CR and LF as `%22`, `%0D`, `%0A`, as
      browsers do; everything else is UTF-8. `Content-Type` of a file part: `application/octet-stream`.
- [ ] **Step 5: Run them and lint.** Expected: PASS.
- [ ] **Step 6: Commit** - `#412: add the mobile HTTP client and events`

---

### Task 3: Stored servers and settings

**Files:**

- Create: `packages/mobile/src/store.ts`, `src/servers.ts`, `src/settings.ts` with specs,
  `src/testing/fake-storage.ts`

**Interfaces:**

- Consumes: `normalizeNewServer`, `normalizeServerChanges`, `changesConnection` from
  `@bitbutler/core/servers.js`; `getCookieJar` from `@bitbutler/core/qb/session.js`;
  `requireString`, `requireNonEmptyHost` from `@bitbutler/core/server-validation.js`
- Produces:

```ts
export type PreferencesStorage = Pick<PreferencesPlugin, 'get' | 'set'>;
export interface PasswordStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
/** `ServerRecord` as it is stored; the password is not part of it. */
export type StoredServer = ServerRecord;
export interface Database {
  version: 1;
  servers: StoredServer[];
  /** JSON text by settings id, as in the desktop's settings table. */
  settings: Record<string, string>;
}
export class MobileStore {
  static open(preferences: PreferencesStorage): Promise<MobileStore>;
  get data(): Readonly<Database>;
  /** Changes the data in memory at once and resolves when it is written. */
  update(change: (data: Database) => void): Promise<void>;
}
export function createServers(
  store: MobileStore,
  passwords: PasswordStorage,
): {
  api: BitButlerAPI['server'];
  core: CorePlatform['servers'];
  /** Removes the password and the session of a server; a failure is logged, not thrown. */
  forget(id: string): Promise<void>;
};
export function createSettings(store: MobileStore): BitButlerAPI['settings'];
```

- `fake-storage.ts`: in-memory `createFakePreferences(initial?)` and `createFakePasswords(initial?)`
  whose content (a `Map`) is readable from the spec, both with `vi.fn` methods.

- [ ] **Step 1: Write the failing tests** `store.spec.ts`:
  - `starts empty` when nothing is stored; `reads what was stored` by a second `open`.
  - `changes memory at once`: `data` shows the change before the returned promise settles.
  - `writes in order`: two `update` calls where the first `set` finishes later than it would without
    waiting; the stored text ends up with both changes.
  - `a failed write rejects, and the next one still runs`.
  - `a change that throws leaves the data as it was`: apply it to a copy, then swap.
  - `keeps unreadable data`: `database` is `{broken`; the store is empty, the text is stored under
    `database.unreadable`, an error is logged.
- [ ] **Step 2: Write the failing tests** `servers.spec.ts`, the rules of
      `packages/electron/src/ipc/server.ts`:
  - `list` is ordered by `created_at`, newest first, and contains no password.
  - `add` returns the new id, sets `has_password`, and stores the password only in the password
    storage under `password.<id>`. An empty password stores nothing and gives `has_password: false`.
    With `auto_login` the flag of every other server is cleared.
  - `add` with an existing id throws `A server with the same id already exists.` The same host twice
    is allowed, with any port.
  - if writing the password fails, no server is added; if writing the database fails, the password is
    removed again and the server is not in the list.
  - `update` changes only the given fields; no `password` key keeps the password, an empty one removes
    it. Changing host, port or protocol clears `export_available`, `webapi_version`, `qb_version`. An
    unknown id gives `{ updated: false }`. No changes object throws `No changes provided.`
  - `delete` removes the server, the password and the cookie (`getCookieJar()`), and returns
    `{ deleted: false }` for an unknown id.
  - `getById` and `getByHost` return `null` when there is none.
  - `core.getTarget` returns only protocol, host, port, username, or `null`.
  - `core.getPassword` returns `''` without a password, and throws
    `The stored password is missing. Enter it again in the server's settings.` when
    `has_password` is set but the storage has none.
  - `core.setConnectionInfo` is visible in `getConnectionInfo` at once. A failed write is logged.
- [ ] **Step 3: Write the failing tests** `settings.spec.ts`, the rules of
      `packages/electron/src/ipc/settings.ts`: `null` for a missing or unreadable entry; `upsert` then
      `get` returns an equal value that is not the same object; `upsert` without a value stores `null`;
      `delete` removes it; an empty id throws `settings: id is required`; two `upsert` calls without
      waiting leave the second value stored after reopening the store.
- [ ] **Step 4: Run them.** Expected: FAIL.
- [ ] **Step 5: Implement.** Adding writes the password first, then the database; deleting the other
      way round. When the database write of an `add` fails, take the server out of memory again.
      New ids come from `crypto.randomUUID()`.
- [ ] **Step 6: Run them and lint.** Expected: PASS.
- [ ] **Step 7: Commit** - `#412: store servers and settings on the phone`

---

### Task 4: Configuration export and import

**Files:**

- Create: `packages/mobile/src/shared-files.ts`, `src/file-picker.ts`, `src/configuration.ts` with
  specs, `src/testing/fake-files.ts`

**Interfaces:**

- Consumes: `MobileStore`, `createServers(...).forget`, `toBase64`; `buildConfiguration`,
  `parseConfiguration`, `describeConfiguration`, `planImport` from `@bitbutler/core/configuration.js`
- Produces:

```ts
export type FileStorage = Pick<FilesystemPlugin, 'writeFile' | 'rmdir' | 'readFile' | 'deleteFile'>;
export type ShareSheet = Pick<SharePlugin, 'share'>;
/** Writes the files to the cache folder and opens the share sheet. False when it was closed. */
export function createFileSharing(
  files: FileStorage,
  sheet: ShareSheet,
): (items: { name: string; data: Uint8Array }[]) => Promise<boolean>;
export interface PickedFile {
  name: string;
  data: Uint8Array;
}
/** Opens the system's file picker through a file input. Undefined when it was closed. */
export function pickFile(document: Document): Promise<PickedFile | undefined>;
export function createConfiguration(deps: {
  store: MobileStore;
  forget(id: string): Promise<void>;
  shareFiles: ReturnType<typeof createFileSharing>;
  pickFile(): Promise<PickedFile | undefined>;
}): BitButlerAPI['config'];
```

- [ ] **Step 1: Write the failing tests** `shared-files.spec.ts`:
  - the folder `share` in the `CACHE` directory is emptied first, and a missing folder is no error;
    each file is written there as base64 with `recursive: true`; `share` gets the returned URIs in
    `files`.
  - returns `true` when the sheet resolves, `false` when it rejects with `Share canceled`; any other
    error is thrown on.
  - The files are not deleted afterwards: the receiving app may still be reading them.
- [ ] **Step 2: Write the failing tests** `file-picker.spec.ts` (first line
      `// @vitest-environment jsdom`): a `change` event resolves with name and bytes, a `cancel` event
      with `undefined`, and the input is gone from the document after both. The input has no `accept`,
      since Android does not know the `.bbc` type and would gray the files out.
- [ ] **Step 3: Write the failing tests** `configuration.spec.ts`:
  - `exportToFile` shares one file named `bitbutler-<YYYY-MM-DD>.bbc`; `parseConfiguration` reads it
    back; the text contains neither a password nor a username. The result is
    `{ canceled: false, path: <file name> }`, or `{ canceled: true }` when the sheet was closed.
    Servers are ordered by `created_at`, oldest first, then by id, and settings by id, as in
    `configuration-store.ts` of the desktop.
  - `openPicker` returns `undefined` when closed, otherwise an identifier that ends with the file name.
    Another extension than `.bbc` (any letter case) throws
    `Only .bbc configuration files can be read.`
  - `read` with an identifier that was not picked throws `Only a picked file can be read.`; otherwise
    it returns the metadata with `exists` set for local ids.
  - `importFile` of a new server: empty username, `has_password: false`. Of an existing server with the
    same address: name and `auto_login` change; username, password and connection info stay. With
    another address: username empty, `has_password: false`, connection info `null`, `forget` called.
    Only one server keeps `auto_login`. `startup` and `pathMappings` are left out of the settings
    (`platform: 'mobile'`). The result is `{ settings: <applySettings>, servers: <count> }`.
  - `importFile` stores everything with a single `preferences.set` call. When that fails it throws and
    `forget` is not called.
  - `importFile` checks `applySettings` and `serverIds` as the desktop does, with the same messages
    (`packages/electron/src/ipc/configuration.ts`). After a successful import the identifier is no
    longer valid.
- [ ] **Step 4: Run them.** Expected: FAIL.
- [ ] **Step 5: Implement.** Picked files stay in a `Map` in memory; the identifier is
      `picked/<uuid>/<name>`.
- [ ] **Step 6: Run them and lint.** Expected: PASS.
- [ ] **Step 7: Commit** - `#412: export and import the configuration on the phone`

---

### Task 5: Torrent files

**Files:**

- Create: `packages/core/src/torrents/export-files.ts` with a spec,
  `packages/mobile/src/torrents.ts` with a spec
- Modify: `packages/electron/src/ipc/export.ts` (and its spec if it covers the moved functions)

**Interfaces:**

- Consumes: `exportTorrentFile(serverId, hash): Promise<Uint8Array>` from
  `@bitbutler/core/qb/torrent-details.js`; `parseTorrentBufferToDraft` from
  `@bitbutler/core/torrents/parse-torrent.js`; `shareFiles` from Task 4
- Produces, in the core (moved out of the Electron `export.ts`, behavior unchanged):

```ts
export function sanitizeFilename(name: string): string;
export function describeExportError(err: unknown): string;
/** `<name>.torrent`, or `<name>-<first 8 of the hash>.torrent` when `used` has it. Adds it to `used`. */
export function torrentFileName(item: ExportTorrentFileItem, used: Set<string>): string;
```

- Produces, in the mobile package:

```ts
export function createTorrentFiles(shareFiles: ReturnType<typeof createFileSharing>): {
  torrent: BitButlerAPI['torrent'];
  saveTorrentFiles: BitButlerAPI['export']['saveTorrentFiles'];
};
```

- [ ] **Step 1: Write the core spec**: `a/b:c` gives `a_b_c`, an empty name gives `torrent`, two items
      named `x` give `x.torrent` and `x-<hash8>.torrent`; `describeExportError` gives
      `404 Not Found` for a `QbBridgeError` with status 404, else the message. Run it: FAIL.
- [ ] **Step 2: Move the functions** and use them in `export.ts`, for the single and the multiple save.
      Run the core spec and `npx vitest run src/ipc/export` in `packages/electron`. Expected: PASS
      without a changed expectation.
- [ ] **Step 3: Write the mobile spec**, with `vi.mock('@bitbutler/core/qb/torrent-details.js')`:
  - `parse` with the bytes of a small torrent (build one in the spec: a bencoded single-file torrent)
    returns name, size, files and `infoHashV1`; with broken bytes a draft with an `error`; without bytes
    `code: 'INVALID_PAYLOAD'`, with a path `code: 'READ_FAILED'`, as in `ipc/torrent.ts` of the
    desktop.
  - `deleteFile` returns `{ ok: false, error: 'Not available on this platform.' }`, `scanFolder` `[]`.
  - `saveTorrentFiles` shares all files in one call; a failed item is in `failed` and the others are
    shared; when all fail, the sheet does not open; an empty list or a closed sheet gives
    `cancelled: true`. `savedPaths` holds the file names.
- [ ] **Step 4: Run it** (FAIL), **implement, run again with lint** (PASS), and
      `npm run build:electron`.
- [ ] **Step 5: Commit** - `#412: save torrent files on the phone`

---

### Task 6: The bridge

**Files:**

- Create: `packages/mobile/src/bridge.ts`, `src/bridge.spec.ts`, `src/index.ts`,
  `src/testing/fake-plugins.ts`
- Modify: `packages/shared/src/models/electron.model.ts` (`'android'` in `HostPlatform`)

**Interfaces:**

- Consumes: everything above; `setCorePlatform`; `dispatchQbCall(method, args)`; `QB_METHODS`
  (names like `torrents.stop`) from `@bitbutler/shared`; the four functions of
  `@bitbutler/core/qb/add-queue.js`
- Produces:

```ts
// bridge.ts
export interface MobilePlugins {
  http: NativeHttp;
  preferences: PreferencesStorage;
  passwords: PasswordStorage;
  files: FileStorage;
  share: ShareSheet;
  browser: Pick<BrowserPlugin, 'open'>;
  app: Pick<AppPlugin, 'exitApp'>;
  pickFile(): Promise<PickedFile | undefined>;
}
export function buildBridge(plugins: MobilePlugins): Promise<BitButlerAPI>;
// index.ts
export function createMobileBridge(): Promise<BitButlerAPI>;
```

What each group does:

| Group                                                          | On the phone                                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `appPlatform`                                                  | `'mobile'`                                                                                                                                                                                                                                     |
| `qb`                                                           | built from `QB_METHODS` over `dispatchQbCall`                                                                                                                                                                                                  |
| `qbPoll`, `torrentQueue`                                       | event hubs fed by `CorePlatform.events`, and the core's queue functions                                                                                                                                                                        |
| `server`, `settings`, `config`, `torrent`, `saveTorrentFiles`  | Tasks 3-5; `server.setActive` does nothing                                                                                                                                                                                                     |
| `electron`                                                     | `openExternalUrl` opens `http(s)` links with `browser.open`, others are refused with a log message; `quit` calls `exitApp`; `getPlatform` `'android'`; `isDev` `false`; `getDownloadsPath` `''`; `checkForUpdate` `{ updateAvailable: false }` |
| `updater`                                                      | `getCapability` `{ mode: 'none', installKind: 'unknown' }`                                                                                                                                                                                     |
| `notification.show`                                            | `{ ok: true, shown: false }`; with `ok: false` the app would ask for the browser's permission                                                                                                                                                  |
| `log.write`                                                    | nothing: the console already goes to Android's log, and writing to it here would loop                                                                                                                                                          |
| `window`                                                       | `setOpenFilesEnabled` returns what it got, `drain*` and `simulateOpenFiles` `[]`                                                                                                                                                               |
| the rest: subscriptions; `void` calls; calls that need a value | return a function that does nothing; do nothing; reject with `Not available on this platform.`                                                                                                                                                 |

- [ ] **Step 1: Write the failing tests** `bridge.spec.ts`. `createFakePlugins()` joins the fakes of
      Tasks 2-5. Call `resetPoller()` and clear `getCookieJar()` after each test.
  - `has every member of BitButlerAPI`: the `BitButlerAPI` return type covers this at compile time;
    test that every name in `QB_METHODS` is a function on `bridge.qb`.
  - `logs in and lists torrents`: against a small fake qBittorrent handler (login answers `Ok.` with
    `Set-Cookie: SID=abc; HttpOnly`, everything else 403 without `Cookie: SID=abc`): add a server,
    `qb.auth.login`, then `qb.torrents.info` returns `{ ok: true, data }`.
  - `maps failures`: an unreachable host gives `UNREACHABLE`, a wrong password (login answers 401)
    `UNAUTHENTICATED`.
  - `logs in again when the session expired`: the handler stops accepting the cookie once.
  - `polls`: `qb.poll.configure` and `qb.poll.start` make `qbPoll.onEvent` receive a maindata event.
  - `the add queue reports separate objects`: enqueue a torrent from bytes; the statuses recorded from
    `onUpdate` are `pending`, `adding`, ..., `done`, each in a different object.
  - `changing a result or an argument afterwards does not reach the core`: the result of
    `torrentQueue.list()`, and the payload passed to `enqueue`.
  - `refuses a link that is not http(s)`: `openExternalUrl('intent://x')` does not call `open`.
  - `core files`: a missing file rejects with `code: 'ENOENT'` when the plugin rejects with
    `code: 'OS-PLUG-FILE-0008'`; other errors are passed on.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Copy with `structuredClone` in one place: a wrapper around each group
      whose functions reach the core or the store. Do not wrap subscriptions, the hubs copy already.
      `events.session` and `events.serverState` do nothing (menu and tray on the desktop).
      `setCorePlatform` is called before the bridge is returned. `index.ts` only passes the real plugins
      and `() => pickFile(document)`.
- [ ] **Step 4: Run the specs of the package, `npm run typecheck` and lint.** Expected: PASS.
- [ ] **Step 5: Commit** - `#412: implement the app interface for the phone`

---

### Task 7: The mobile build of the app

**Files:**

- Create: `packages/app/src/platform/install-bridge.ts`, `install-bridge.mobile.ts`
- Modify: `packages/app/src/main.ts`, `packages/app/angular.json`, `packages/app/package.json`, root
  `package.json`, `.github/workflows/bitbutler-pr.yml`,
  `packages/app/src/app/services/platform.service.ts` (+ spec),
  `packages/app/src/app/pages/settings/notifications/notifications.ts`, `.html`, `.spec.ts`

**Interfaces:**

- Produces: `installBridge(): Promise<void>` in both files; `npm run build:mobile`; the capability
  `osNotifications` (desktop only)

- [ ] **Step 1: Write the failing specs**: `osNotifications` is `true` on the desktop and `false` on
      mobile; the notifications page has no `#notifications-os-enabled` on mobile and still has
      `#notifications-app-enabled`, and has both on the desktop.
      Run: `cd packages/app && npx ng test --watch=false --include "**/platform.service.spec.ts" --include "**/notifications.spec.ts"`.
      Expected: FAIL.
- [ ] **Step 2: Implement them.** Remove the `TODO(capacitor)` comment about iOS too: iOS is not
      planned. Run the two specs again. Expected: PASS.
- [ ] **Step 3: Install the bridge.** `install-bridge.ts` resolves without doing anything (the Electron
      preload script has set `window.bitbutler`). `install-bridge.mobile.ts` sets
      `window.bitbutler = await createMobileBridge()`. In `main.ts`:

```ts
ModuleRegistry.registerModules([AllCommunityModule]);

installBridge()
  .then(() => {
    // The logger writes through window.bitbutler, so it can only start after it is there.
    initRendererLogger();
    return bootstrapApplication(App, appConfig);
  })
  .catch((err) => console.error(err));
```

- [ ] **Step 4: Add the build.** The `mobile` configuration in `angular.json` becomes: `outputPath`
      `../../dist/mobile`, the existing environment replacement plus the one for `install-bridge.ts`, and
      `allowedCommonJsDependencies` with the list of the base options (if there is one) plus `path` and
      `queue-microtask`. Remove its `optimization`, `extractLicenses` and `sourceMap`: it is combined with
      `production` or `development` now, and nothing else uses it (`grep -rn "mobile" package.json
  packages/app/package.json scripts`). Scripts: in the app
      `build:mobile: ng build --configuration production,mobile --base-href ./`; in the root
      `build:mobile: npm run build:core && npm run build:mobile --workspace=packages/app`.
      Add `npm run build:mobile` as the last step of `compile-check` in the PR workflow.
- [ ] **Step 5: Check both bundles.**

```bash
npm run build:ui && npm run build:mobile
grep -l "SecureStorage" dist/mobile/browser/*.js      # at least one file
grep -lE "SecureStorage|CapacitorHttp" dist/bitbutler/browser/*.js   # no file
```

Expected: exit 0 for both builds, no new warning.

- [ ] **Step 6: Lint and commit** - `#412: add the mobile build of the app`

---

### Task 8: Documentation and the final check

**Files:**

- Modify: `CLAUDE.md`

- [ ] **Step 1: Update `CLAUDE.md`**: the package table (`@bitbutler/mobile`, `packages/mobile/`,
      "`window.bitbutler` for the Android app"), `npm run build:mobile`, and in a few lines: how the
      bridge gets installed, that data is copied at the border, and where servers, settings and passwords
      are stored.
- [ ] **Step 2: Full check** - `npm run lint && npm test && npm run build:ui && npm run build:mobile`.
      Expected: exit 0. No existing test may have disappeared.
- [ ] **Step 3: The packaged desktop app contains nothing of it.**

```bash
npx electron-builder --linux dir
npx asar list dist-electron/linux-unpacked/resources/app.asar | grep -iE "capacitor|@bitbutler/mobile|dist/mobile"
```

Expected: the second command prints nothing. If it does, exclude it in `build.files` of the root
`package.json`.

- [ ] **Step 4: Commit** - `#412: describe the mobile layer in the docs`, then run the review of the
      whole branch and fix what it finds.
- [ ] **Step 5: Push the branch and report. Do not open a PR and do not remove `docs/` yet.** The user
      first tries the desktop app on another machine. Name in the report every point where the plan had to
      be changed, and the last commit that contains the design: stage 3 needs it.
