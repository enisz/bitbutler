# Updates Pane and Settings Without a Server - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Settings open without a signed-in server (app-level panes only, guarded routes), and "Check for updates" becomes an Updates pane with the startup check reporting through a toast with a "Details" button.

**Architecture:** A `signedInServerId` signal in `ServerStoreService` is the one source of "signed in"; the settings shell hides the server-bound group and actions without it, and two router guards keep server-bound routes closed. The main process reports an update `mode` and `installKind` instead of `supported`; a new root `UpdateCheckService` holds the last check result, which the new `Updates` pane renders. The update modal is removed.

**Tech Stack:** Angular 22 (zoneless, signals, standalone OnPush components), Vitest via `@angular/build:unit-test`, Electron main process in TypeScript with Vitest, ngx-translate, ngx-markdown, ng-bootstrap.

**Spec:** `docs/superpowers/specs/2026-12-26-updates-pane-design.md` (read it first). The approved mockup is not in the repo; the spec and this plan describe it.

## Global Constraints

- Read `CLAUDE.md` at the repo root first and follow it.
- Branch: `397-mobile-first-redesign`. Commit messages: `#397: <short description>`. Never add Claude attribution (no `Co-Authored-By`, no "Generated with", no session links).
- Stage files by explicit path. Never `git add -A` or `git add .`.
- Use `-` (hyphen), never an em dash, in code comments, strings and commit messages.
- Every user-visible string goes through ngx-translate, in both `packages/app/public/i18n/us.json` (English) and `packages/app/public/i18n/hu.json` (Hungarian). Keep both files valid JSON with 2-space indent and a trailing newline; the key order of existing keys must not change.
- Toast rules (CLAUDE.md "Toasts"): Title-Case title describing the outcome, message is the variable detail only.
- Signals for state (`signal`, `computed`, `effect`), no new `BehaviorSubject`. Components are standalone with `ChangeDetectionStrategy.OnPush`.
- Tests: write the failing test first, run it, see it fail, then implement.
- Commands (run from the repo root unless stated):
  - App unit tests for one folder or file: `cd packages/app && npx ng test --include <path relative to packages/app>`
  - Electron tests for one file: `cd packages/electron && npx vitest run src/<file>`
  - Full suite: `npm test` (exit code 0 = pass)
  - Lint (zero warnings allowed): `npm run lint` (exit code 0 = pass)
  - Format changed files: `npx prettier --write <paths>`
- This runs on a headless server: no Electron window, no screenshots. Tests and lint are the gate; the UI is checked later on a desktop.
- Do not remove or commit anything under `docs/` other than this plan's own progress, and do not delete the `docs/` folder.
- After the last task: `npm run lint` and `npm test` must both exit 0, then `git push` (the branch already tracks `origin/397-mobile-first-redesign`).

## Review Focus

1. Session ends while a server-bound settings pane is open (disconnect, `forceLogout`, expired session): the user must not be left on a pane that needs a server; the guard and the shell must react to `signedInServerId` going `null`.
2. Server switch through an existing cookie (`hasCookie` true, no `auth.login` call): the user is signed in and must count as signed in.
3. The release list returned by GitHub is empty, has fewer than 3 or more than 3 releases, or a release has an empty `body`: the Changes section must render without errors and "Earlier versions" appears only when there are more than 3.
4. The startup automatic check finds the skipped version: no toast; the manual check still shows it.
5. A check fails (offline, GitHub rate limit): the pane shows the error inline with a retry, and nothing stays stuck in "checking".

Tests pinning each line are part of Tasks 1, 2, 6, 7 and 8.

---

### Task 1: The signed-in state

**Files:**

- Modify: `packages/app/src/app/services/server-store.service.ts`
- Modify: `packages/app/src/app/services/qb.service.ts` (the `auth` object, around lines 46-60)
- Modify: `packages/app/src/app/services/ui-command-handler.service.ts` (`handleServerSwitch`, after `this.serverStoreService.select(serverId);`)
- Test: `packages/app/src/app/services/server-store.service.spec.ts`, `packages/app/src/app/services/qb.service.spec.ts`, `packages/app/src/app/services/ui-command-handler.service.spec.ts`

**Interfaces:**

- Produces, in `ServerStoreService`:
  - `readonly signedInServerId: Signal<string | null>` (initially `null`; not persisted - a renderer reload starts signed out)
  - `readonly signedIn: Signal<boolean>` (`computed(() => this.signedInServerId() !== null)`)
  - `markSignedIn(serverId: string): void`
  - `markSignedOut(): void`

Why: `currentServerId` is the _selected_ server and is set on the login page too, so it cannot tell whether a session exists.

- [ ] **Step 1: Write the failing tests**

In `server-store.service.spec.ts`:

```ts
it('starts signed out and follows markSignedIn / markSignedOut', () => {
  expect(service.signedInServerId()).toBeNull();
  expect(service.signedIn()).toBe(false);
  service.markSignedIn('srv-1');
  expect(service.signedInServerId()).toBe('srv-1');
  expect(service.signedIn()).toBe(true);
  service.markSignedOut();
  expect(service.signedIn()).toBe(false);
});
```

In `qb.service.spec.ts` (use the file's existing setup for `window.bitbutler.qb.auth`; inject the real or mocked `ServerStoreService` the way the file already does, adding `markSignedIn`/`markSignedOut` spies if it is mocked):

```ts
it('marks the server signed in after a successful login', async () => {
  /* auth.login resolves {ok:true,data:{loggedIn:true}} */
  await service.auth.login('srv-1');
  expect(serverStore.markSignedIn).toHaveBeenCalledWith('srv-1');
});
it('does not mark signed in when the login is refused', async () => {
  /* {loggedIn:false} */
  await service.auth.login('srv-1');
  expect(serverStore.markSignedIn).not.toHaveBeenCalled();
});
it('marks signed out on logout, even when the logout call fails', async () => {
  /* reject */
  await service.auth.logout('srv-1').catch(() => {});
  expect(serverStore.markSignedOut).toHaveBeenCalled();
});
```

In `ui-command-handler.service.spec.ts`, next to the existing server switch tests:

```ts
it('marks the server signed in after switching through an existing session', async () => {
  // hasCookie resolves true, so auth.login is not called
  // ...trigger the switch as the neighbouring tests do...
  expect(serverStoreMock.markSignedIn).toHaveBeenCalledWith('srv-2');
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd packages/app && npx ng test --include src/app/services/server-store.service.spec.ts --include src/app/services/qb.service.spec.ts --include src/app/services/ui-command-handler.service.spec.ts`
Expected: the new tests FAIL (`markSignedIn` is not a function / not called).

- [ ] **Step 3: Implement**

- `ServerStoreService`: the signal, the computed and the two methods above.
- `QbService.auth.login`: after the unwrapped result, if `result.loggedIn` call `this.serverStoreService.markSignedIn(serverId)`; return the result unchanged. Inject `ServerStoreService` if the service does not already have it (check for a circular injection first; `QbService` already uses it in `forceLogout`).
- `QbService.auth.logout`: call `markSignedOut()` in a `finally`, so `forceLogout` and `disconnect` both sign out.
- `handleServerSwitch`: call `this.serverStoreService.markSignedIn(serverId)` right after `select(serverId)`.

- [ ] **Step 4: Run the tests again**

Same command. Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/services/server-store.service.ts packages/app/src/app/services/server-store.service.spec.ts packages/app/src/app/services/qb.service.ts packages/app/src/app/services/qb.service.spec.ts packages/app/src/app/services/ui-command-handler.service.ts packages/app/src/app/services/ui-command-handler.service.spec.ts
git commit -m "#397: the app knows whether a server is signed in, not only selected"
```

---

### Task 2: Settings without a server

**Files:**

- Modify: `packages/app/src/app/pages/settings-shell/settings-shell.model.ts`
- Modify: `packages/app/src/app/pages/settings-shell/settings-shell.ts`
- Modify: `packages/app/src/app/pages/settings/settings-page.config.ts`
- Modify: `packages/app/src/app/pages/settings/settings-page.ts`, `settings-page.html`
- Modify: `packages/app/src/app/pages/settings/backup/backup.ts` (and `backup.html` only if needed)
- Test: `settings-shell.spec.ts`, `settings-page.spec.ts`, `backup/backup.spec.ts` in the same folders

**Interfaces:**

- Consumes: `ServerStoreService.signedIn` (Task 1).
- Produces:
  - `SettingsNavGroup.requiresServer?: boolean` and `SettingsActionDef.requiresServer?: boolean` (doc comment: "Hidden without a signed-in server.")
  - `export function serverBoundPaneIds(config: SettingsPageConfig): ReadonlySet<string>` in `settings-page.config.ts`: the ids of every pane inside a group with `requiresServer: true`.
  - `SettingsShell` input `signedIn = input(true)`.

- [ ] **Step 1: Write the failing tests**

`settings-page.spec.ts`:

```ts
it('marks the current server group and the disconnect action as server-bound', () => {
  const config = buildSettingsPageConfig(() => 'x');
  const group = config.groups.find(
    (g) => g.labelKey === 'pages.settings.nav.group.current-server',
  )!;
  expect(group.requiresServer).toBe(true);
  const disconnect = config.groups.flatMap((g) => g.entries).find((e) => e.id === 'disconnect')!;
  expect(disconnect.kind === 'action' && disconnect.requiresServer).toBe(true);
});
it('lists the server-bound panes', () => {
  expect([...serverBoundPaneIds(buildSettingsPageConfig(() => ''))].sort()).toEqual(
    [
      'bandwidth',
      'categories',
      'path-mappings',
      'polling',
      'queue-limits',
      'seeding-ratios',
      'storage',
      'tags',
    ].sort(),
  );
});
it('goes back to the login page when no server is signed in', () => {
  // ServerStoreService mock: signedIn = signal(false)
  page.onBack();
  expect(router.navigate).toHaveBeenCalledWith(['/login']);
});
it('does not load qBittorrent preferences without a signed-in server', () => {
  // signedIn false, currentServerId 'srv-1' (selected on the login page)
  expect(qbServiceMock.app.preferences).not.toHaveBeenCalled();
});
```

(Keep the existing "goes back to the torrent list" behaviour tested for `signedIn = true`.)

`settings-shell.spec.ts`:

```ts
it('hides server-bound groups and actions when not signed in', () => {
  // config with: group A (no flag) holding pane 'general' and action 'disconnect' {requiresServer:true};
  // group B {requiresServer:true} holding pane 'polling'
  fixture.componentRef.setInput('signedIn', false);
  fixture.detectChanges();
  const ids = component.groups().flatMap((g) => g.entries.map((e) => e.id));
  expect(ids).toEqual(['general']);
});
it('re-hides them when the session ends while open', () => {
  fixture.componentRef.setInput('signedIn', true);
  fixture.detectChanges();
  fixture.componentRef.setInput('signedIn', false);
  fixture.detectChanges();
  expect(component.panes().map((p) => p.id)).not.toContain('polling');
});
```

`backup.spec.ts`:

```ts
it('treats a selected but not signed-in server as no server', () => {
  // currentServer is set (login page selection), signedIn false
  expect(root.querySelector('[data-testid="backup-no-server"]')).not.toBeNull();
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `cd packages/app && npx ng test --include src/app/pages/settings --include src/app/pages/settings-shell`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement**

- Model: the two optional `requiresServer` fields.
- Config: `requiresServer: true` on the `pages.settings.nav.group.current-server` group and on the `disconnect` action; export `serverBoundPaneIds`.
- Shell: `isAvailable` also drops an action with `requiresServer` when `!signedIn()`; `groups` drops a group with `requiresServer` when `!signedIn()`. Panes and the active pane follow automatically because they derive from `groups`.
- Settings page: `signedIn = this.serverStoreService.signedIn`; pass `[signedIn]="signedIn()"` to the shell; `onBack()` navigates to `['/login']` when not signed in, else to the torrent list as today; the preferences effect reads both `signedIn()` and `currentServerId()` and calls `loadPreferences(signedIn ? serverId : null)`.
- Backup: the "server" used for the Torrents card is `signedIn() ? currentServer() : null`.

- [ ] **Step 4: Run the tests again**

Same command. Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/pages/settings-shell packages/app/src/app/pages/settings/settings-page.config.ts packages/app/src/app/pages/settings/settings-page.ts packages/app/src/app/pages/settings/settings-page.html packages/app/src/app/pages/settings/settings-page.spec.ts packages/app/src/app/pages/settings/backup
git commit -m "#397: settings show only the app panes without a signed-in server"
```

---

### Task 3: Route guards

**Files:**

- Create: `packages/app/src/app/guards/server-session.guard.ts`
- Create: `packages/app/src/app/guards/server-session.guard.spec.ts`
- Modify: `packages/app/src/app/app.routes.ts` (the `torrent-list` route)
- Modify: `packages/app/src/app/pages/settings/settings.routes.ts` (the `:pane` route)
- Test: also `packages/app/src/app/pages/settings/settings.routes.spec.ts` if it asserts the route shape

**Interfaces:**

- Consumes: `ServerStoreService.signedIn` (Task 1), `serverBoundPaneIds`, `buildSettingsPageConfig`, `SETTINGS_PAGE_BASE_PATH` (Task 2).
- Produces:
  - `export const signedInGuard: CanActivateFn` - `true` when signed in, else `router.parseUrl('/login')`.
  - `export const settingsPaneGuard: CanActivateFn` - reads `route.paramMap.get('pane')`; a server-bound pane without a session returns `router.parseUrl(SETTINGS_PAGE_BASE_PATH)`; everything else `true`. Build the id set once at module level with `serverBoundPaneIds(buildSettingsPageConfig(() => ''))`.
  - A session ending while a pane is open needs no extra guard: Task 2's shell drops the pane, and disconnect and `forceLogout` already navigate to `/login`.

- [ ] **Step 1: Write the failing tests** (`server-session.guard.spec.ts`, using `TestBed.runInInjectionContext` with a `ServerStoreService` mock `{ signedIn: signal(false) }` and the real `Router`)

```ts
it('lets the torrent list open when signed in', () => {
  signedIn.set(true);
  expect(run(signedInGuard)).toBe(true);
});
it('sends the torrent list to the login page without a session', () => {
  expect(serialize(run(signedInGuard))).toBe('/login');
});
it.each(['general', 'appearance', 'servers', 'backup', 'about', 'updates'])(
  'opens the app pane %s without a session',
  (pane) => {
    expect(runPane(pane)).toBe(true);
  },
);
it.each(['polling', 'bandwidth', 'tags', 'categories', 'path-mappings'])(
  'sends the server pane %s to the settings menu without a session',
  (pane) => {
    expect(serialize(runPane(pane))).toBe('/pages/settings');
  },
);
it('opens a server pane when signed in', () => {
  signedIn.set(true);
  expect(runPane('polling')).toBe(true);
});
```

(`run` calls the guard with empty route/state; `runPane(id)` builds an `ActivatedRouteSnapshot`-like object whose `paramMap` is `convertToParamMap({ pane: id })`; `serialize` turns a `UrlTree` into a string with `router.serializeUrl`.)

- [ ] **Step 2: Run them and see them fail**

Run: `cd packages/app && npx ng test --include src/app/guards`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement** the two guards and wire them: `canActivate: [signedInGuard]` on `torrent-list`, `canActivate: [settingsPaneGuard]` on `{ path: ':pane', children: [] }`.

- [ ] **Step 4: Run** `cd packages/app && npx ng test --include src/app/guards --include src/app/pages/settings` - Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/guards packages/app/src/app/app.routes.ts packages/app/src/app/pages/settings/settings.routes.ts
git commit -m "#397: routes that need a server are guarded"
```

---

### Task 4: Entry points before signing in (login gear, Electron menu)

**Files:**

- Modify: `packages/app/src/app/pages/login/login.html` (the `.login-quick-settings` block), `login.ts`, `login.scss` if needed
- Modify: `packages/electron/src/menu.ts`
- Modify: `packages/app/public/i18n/us.json`, `hu.json`
- Test: `packages/app/src/app/pages/login/login.spec.ts`, `packages/electron/src/menu.spec.ts`

**Interfaces:**

- Consumes: `CommandBusService`, command `{ type: 'UI_OPEN_SETTINGS' }` (exists).
- Produces: login button `data-testid="login-open-settings"`.

- [ ] **Step 1: Write the failing tests**

`login.spec.ts`:

```ts
it('opens the settings from the gear button', () => {
  root.querySelector<HTMLButtonElement>('[data-testid="login-open-settings"]')!.click();
  expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS' });
});
```

`menu.spec.ts` - replace the test "Settings menu > is hidden when logged out" with:

```ts
it('shows only the app items when logged out', async () => {
  const template = await buildMenu();
  const menu = findItem(template, byLabel('electron.menu.settings-menu'))!;
  const labels = (menu.submenu as MenuItemConstructorOptions[])
    .filter((i) => i.label)
    .map((i) => i.label);
  expect(labels).toEqual(['electron.menu.app-settings', 'electron.menu.manage-servers']);
});
```

Keep "is shown with the expected accelerators when logged in" unchanged (all five items when logged in).

- [ ] **Step 2: Run them and see them fail**

Run: `cd packages/app && npx ng test --include src/app/pages/login` and `cd packages/electron && npx vitest run src/menu.spec.ts`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement**

- Login: a fourth button in `.login-quick-settings`, after the three quick settings: `type="button"`, classes `btn btn-link bb-quick-setting`, `data-testid="login-open-settings"`, `faGear` icon, `[bbTooltip]` and `aria-label` from `pages.login.open-settings`, click emits `{ type: 'UI_OPEN_SETTINGS' }`. If `.bb-quick-setting` is styled inside `bb-quick-setting.scss` (encapsulated), copy that rule into `login.scss` so the gear matches the other three.
- Electron menu: the Settings menu is built always; when logged out its submenu holds only `app-settings` and `manage-servers` (with their accelerators); `qb-settings`, `manage-tags`, `manage-categories` and the separator between the groups appear only when logged in. The View menu stays logged-in only.
- i18n: `pages.login.open-settings` - us `"Settings"`, hu `"Beállítások"`.

- [ ] **Step 4: Run** both commands again - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/pages/login packages/electron/src/menu.ts packages/electron/src/menu.spec.ts packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: settings open from the login page and the menu before signing in"
```

---

### Task 5: Update mode and install kind from the main process

**Files:**

- Modify: `packages/shared/src/models/updater.model.ts`
- Modify: `packages/electron/src/updater.ts` (`getUpdateCapability`, and the `update-not-available` message key)
- Modify: `packages/app/src/test-setup.ts` (the `updater.getCapability` mock)
- Modify: `packages/app/src/app/services/updater.service.spec.ts` (capability shape)
- Modify: `packages/app/src/app/modals/update-available/update-available.ts`, `.spec.ts` (keep compiling until Task 8)
- Test: `packages/electron/src/updater.spec.ts`

**Interfaces:**

- Produces (shared):

```ts
export type UpdateMode = 'self' | 'download' | 'store' | 'none';
export type InstallKind =
  | 'nsis'
  | 'portable'
  | 'zip'
  | 'appimage'
  | 'deb'
  | 'rpm'
  | 'snap'
  | 'archive'
  | 'development'
  | 'unknown';
export interface UpdateCapability {
  mode: UpdateMode;
  installKind: InstallKind;
}
```

- Detection (keep the existing comments' reasoning):
  - not packaged → `{ installKind: 'development', mode: 'none' }`, except: when `process.env.BB_UPDATE_MODE` is `self`, `download` or `none`, that mode is used (dev-only override so the pane can be checked without a packaged build; ignored when packaged).
  - win32: uninstaller exists → `nsis`/`self`; else `process.env.PORTABLE_EXECUTABLE_FILE` set → `portable`/`download`; else `zip`/`download`.
  - linux: `APPIMAGE` → `appimage`/`self`; `SNAP` → `snap`/`none`; `package-type` file `deb`/`rpm` → that kind/`self`; otherwise → `archive`/`download`.
  - anything else → `unknown`/`download`.
  - `store` is not produced yet (reserved for Android/Play).
- The `update-not-available` event message key moves from `components.modals.update-available.status.no-update-available` to `pages.settings.tab.updates.status.no-update-available` (Task 7 adds the key with the same texts; add it to both JSON files in this task).

- [ ] **Step 1: Write the failing tests** in `updater.spec.ts`, rewriting the existing capability tests to the new shape:

```ts
it('is development/none when not packaged', ...)          // { mode: 'none', installKind: 'development' }
it('honours BB_UPDATE_MODE when not packaged', ...)       // env 'download' -> { mode: 'download', installKind: 'development' }
it('ignores BB_UPDATE_MODE when packaged', ...)
it('is nsis/self on Windows with the uninstaller', ...)
it('is portable/download on Windows with PORTABLE_EXECUTABLE_FILE', ...)
it('is zip/download on Windows otherwise', ...)
it('is appimage/self with APPIMAGE', ...)
it('is snap/none with SNAP', ...)
it.each(['deb', 'rpm'])('is %s/self from the package-type file', ...)
it('is archive/download on Linux otherwise', ...)
```

and update the `update-not-available` expectation to the new key.

- [ ] **Step 2: Run** `cd packages/electron && npx vitest run src/updater.spec.ts` - Expected: FAIL.

- [ ] **Step 3: Implement** the types and `getUpdateCapability(): UpdateCapability`; update the test-setup mock to `{ mode: 'none', installKind: 'development' }` and the `updater.service.spec.ts` fixtures to the new shape (search: `grep -rn "supported" packages/app/src packages/electron/src`). The update modal still compiles against the type until Task 8 deletes it: change its `showUpdateNow` to `this.updaterService.capability()?.mode === 'self'` and its spec fixtures from `{ supported: true }` / `{ supported: false }` to `{ mode: 'self', installKind: 'nsis' }` / `{ mode: 'download', installKind: 'portable' }`.

- [ ] **Step 4: Run** the electron test again and `cd packages/app && npx ng test --include src/app/services/updater.service.spec.ts --include src/app/modals/update-available` - Expected: PASS. Also `npm run build:electron` - Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/models/updater.model.ts packages/electron/src/updater.ts packages/electron/src/updater.spec.ts packages/app/src/test-setup.ts packages/app/src/app/services/updater.service.spec.ts packages/app/src/app/modals/update-available packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: the main process reports how the installed build updates"
```

---

### Task 6: Update check state

**Files:**

- Create: `packages/app/src/app/services/update-check.service.ts`, `update-check.service.spec.ts`

**Interfaces:**

- Consumes: `ElectronService.checkForUpdate(): Promise<UpdateCheckResponse>`, `UpdateSettingsService` (`load()`, `save({ skippedVersion })`), `normalizeVersionTag` (`models/update-settings.model.ts`).
- Produces, `UpdateCheckService` (`providedIn: 'root'`):
  - `readonly checking: Signal<boolean>`
  - `readonly result: Signal<UpdateCheckResponse | null>` - the last successful response (releases newest first, as the main process sorts them)
  - `readonly error: Signal<string | null>` - the last failure message, cleared when a check starts
  - `readonly lastCheckedAt: Signal<number | null>` - Unix seconds of the last finished check (success or failure); session memory only
  - `readonly skippedVersion: Signal<string | null>` - loaded from `UpdateSettingsService` in `check()` and set by `skipLatest()`
  - `check(): Promise<UpdateCheckResponse | null>` - returns `null` without calling the main process while `checking()` is true; otherwise sets `checking`, calls the main process, sets `result` (when the response has no `error`) or `error` (`String(response.error)`, or the rejection's message), sets `lastCheckedAt`, always clears `checking` (`finally`)
  - `skipLatest(): Promise<void>` - saves `normalizeVersionTag(result().releases[0].tag_name)` as `skippedVersion` and sets the signal
  - `readonly latestSkipped: Signal<boolean>` - the latest release's normalized tag equals `skippedVersion()`

- [ ] **Step 1: Write the failing tests** (`update-check.service.spec.ts`)

```ts
it('stores the result and the time of a successful check', async () => {
  /* checkForUpdate resolves {updateAvailable:true, releases:[r('v2.1.0')]} */
  await service.check();
  expect(service.result()?.releases?.[0].tag_name).toBe('v2.1.0');
  expect(service.error()).toBeNull();
  expect(service.lastCheckedAt()).toEqual(expect.any(Number));
  expect(service.checking()).toBe(false);
});
it('stores the error and clears checking when the check fails', async () => {
  /* resolves {updateAvailable:false, error:'rate limit'} */
  await service.check();
  expect(service.error()).toBe('rate limit');
  expect(service.checking()).toBe(false);
});
it('clears checking when the main process rejects', async () => {
  /* rejects new Error('offline') */
  await service.check();
  expect(service.checking()).toBe(false);
  expect(service.error()).toBe('offline');
});
it('ignores a second check while one runs', async () => {
  /* first call pending */
  const first = service.check();
  const second = await service.check();
  expect(second).toBeNull();
  await first;
  expect(electronMock.checkForUpdate).toHaveBeenCalledTimes(1);
});
it('remembers the skipped version', async () => {
  await service.check();
  await service.skipLatest();
  expect(updateSettingsMock.save).toHaveBeenCalledWith({ skippedVersion: '2.1.0' });
  expect(service.latestSkipped()).toBe(true);
});
it('knows a stored skipped version after a check', async () => {
  /* load resolves {skippedVersion:'2.1.0'} */
  await service.check();
  expect(service.latestSkipped()).toBe(true);
});
```

- [ ] **Step 2: Run** `cd packages/app && npx ng test --include src/app/services/update-check.service.spec.ts` - Expected: FAIL (module not found).

- [ ] **Step 3: Implement** the service.

- [ ] **Step 4: Run** the same command - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/services/update-check.service.ts packages/app/src/app/services/update-check.service.spec.ts
git commit -m "#397: the update check keeps its result for the session"
```

---

### Task 7: The Updates pane

**Files:**

- Create: `packages/app/src/app/pages/settings/updates/updates.ts`, `updates.html`, `updates.scss`, `updates.spec.ts`
- Modify: `packages/app/src/app/pages/settings/settings-page.config.ts` (replace the `check-for-updates` action with the pane), `settings-page.spec.ts`
- Modify: `packages/app/src/app/pages/settings/settings.interface.ts` (add `'updates'` to `SETTINGS_PANE_IDS`, after `'about'`)
- Modify: `packages/app/src/app/pages/settings/startup/startup.html` (remove the automatic update switch), `startup.spec.ts` if it covers it
- Modify: `packages/app/public/i18n/us.json`, `hu.json`

**Interfaces:**

- Consumes: `UpdateCheckService` (Task 6), `UpdaterService` (`capability`, `status`, `progress`, `transferred`, `total`, `errorMessage`, `updateNow()`, `cancelDownload()`), `ElectronService` (`getBitButlerVersion()`, `getBitButlerReleaseDate()`, `getPlatform()`, `openExternalUrl()`), `GeneralSettingsFormService` (`form.controls.behavior.controls.automaticUpdate`, `loaded`), `formatBytes`, `normalizeVersionTag`, `MarkdownComponent` (ngx-markdown), `LocalTimestampPipe` (takes Unix seconds), `BbSectionCard`, `BbSwitch`, `BbBtnContent`, `BbCallout`, `BbProgress`.
- Produces: component `Updates` (selector `app-updates`); pane entry in the Help group, first after `about`:
  `{ kind: 'pane', id: 'updates', labelKey: 'pages.settings.tab.updates.title', descriptionKey: 'pages.settings.tab.updates.description', icon: faArrowsRotate, requires: 'autoUpdate', loadComponent: () => import('./updates/updates').then((m) => m.Updates) }`. No `requiresServer`.

Layout (follow `backup.html` / `about-content.html` for card markup; `app-bb-section-card` with a title per card, `.bb-cards` container):

1. **Installed version card** (`pages.settings.tab.updates.installed.title`): rows "Version" `v{version}` with the release date (`localTimestamp`), "Install" = `pages.settings.tab.updates.install-kind.<installKind>`.
2. **Search card** (`...search.title`): the `app-bb-switch` for `automaticUpdate` (move it from `startup.html` as is, same label/sub keys); a row with `...search.last-checked` (param `time`, `lastCheckedAt | localTimestamp`) or `...search.never`, and the "Check now" split button (`data-testid="updates-check"`, `...button.check`) disabled while `checking()` or the updater status is `checking`/`downloading`/`downloaded`.
3. **Result card**, shown after a check (nothing before the first check), exactly one state, each with a `data-testid`:
   - `updates-error`: `...result.error-title` + the message + retry button (`updates-retry`) calling `check()`.
   - `updates-up-to-date`: `...result.up-to-date-title` + `...result.up-to-date-text` (`version`).
   - `updates-skipped` (`latestSkipped()` is true): `...result.skipped` (`version`). Skipping only silences the startup toast; this state still offers the action below it, so "Check now" keeps showing the version as the spec says.
   - `updates-available`: title `...result.available-title`; latest version (big) and `...result.behind` (`date`, `count`); the **Changes** section (`...result.changes`): the first 3 releases always shown, each as version + date + `<markdown [data]="cleanedBody(release)">` where `cleanedBody` strips a leading `## What's Changed` heading (copy the logic from the deleted modal: `body.replace(/^#+\s*What's\s*Changed\s*\r?\n/i, '').trim()`, empty body allowed); if there are more than 3, a button `updates-earlier` with `...result.earlier` (`count` = the rest) that reveals all the rest; then the action by `capability().mode`:
     - `self`: code signing callout (see keys), buttons "Skip" (`updates-skip`) and "Update now" (`updates-update-now`, primary) calling `updaterService.updateNow()`;
     - `download`: `...result.manual-text` (`kind` = the install kind label), the asset list of the latest release filtered by platform (same extension table as the deleted modal: win32 `['.exe', '.zip']`, linux `['.appimage', '.deb', '.rpm', '.snap', '.tar.gz']`; fall back to all assets when nothing matches), each a button opening `browser_download_url` with `openExternalUrl`, name and size (`formatBytes`); the code signing callout; "Skip";
     - `none`: `...result.none-text`; "Skip".
   - `updates-downloading` (updater status `checking` after Update now, or `downloading`): `...result.downloading` (`version`), `...result.downloading-sub` (`percent` rounded, `transferred`, `total` via `formatBytes`), a progress bar, `...result.restart-note`, "Cancel" (`updates-cancel`, `general.button.cancel` if it exists, else add `...button.cancel`) calling `cancelDownload()`.
   - Updater status `error` after Update now: show it in the `updates-error` state with `updaterService.errorMessage()`.

i18n - add under `pages.settings.tab.updates` (us / hu):

| key                                                 | us                                                                                                         | hu                                                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `title`                                             | Updates                                                                                                    | Frissítések                                                                                                          |
| `description`                                       | The app's version, looking for new releases and installing them.                                           | Az alkalmazás verziója, új kiadások keresése és telepítése.                                                          |
| `installed.title`                                   | Installed version                                                                                          | Telepített verzió                                                                                                    |
| `installed.version`                                 | Version                                                                                                    | Verzió                                                                                                               |
| `installed.install`                                 | Install                                                                                                    | Telepítés                                                                                                            |
| `install-kind.nsis`                                 | Windows installer (NSIS)                                                                                   | Windows telepítő (NSIS)                                                                                              |
| `install-kind.portable`                             | Portable                                                                                                   | Hordozható                                                                                                           |
| `install-kind.zip`                                  | ZIP archive                                                                                                | ZIP archívum                                                                                                         |
| `install-kind.appimage`                             | AppImage                                                                                                   | AppImage                                                                                                             |
| `install-kind.deb`                                  | Debian package (deb)                                                                                       | Debian csomag (deb)                                                                                                  |
| `install-kind.rpm`                                  | RPM package                                                                                                | RPM csomag                                                                                                           |
| `install-kind.snap`                                 | Snap                                                                                                       | Snap                                                                                                                 |
| `install-kind.archive`                              | Archive (tar.gz)                                                                                           | Archívum (tar.gz)                                                                                                    |
| `install-kind.development`                          | Development build                                                                                          | Fejlesztői build                                                                                                     |
| `install-kind.unknown`                              | Unknown                                                                                                    | Ismeretlen                                                                                                           |
| `search.title`                                      | Search                                                                                                     | Keresés                                                                                                              |
| `search.last-checked`                               | Last checked: {{ time }}                                                                                   | Utoljára keresve: {{ time }}                                                                                         |
| `search.never`                                      | Not checked yet                                                                                            | Még nem kerestél                                                                                                     |
| `button.check`                                      | Check now                                                                                                  | Keresés most                                                                                                         |
| `button.update-now`                                 | Update now                                                                                                 | Frissítés most                                                                                                       |
| `button.skip`                                       | Skip                                                                                                       | Kihagyom                                                                                                             |
| `button.retry`                                      | Try again                                                                                                  | Újra                                                                                                                 |
| `result.up-to-date-title`                           | Up to date                                                                                                 | Naprakész                                                                                                            |
| `result.up-to-date-text`                            | v{{ version }} is the latest release.                                                                      | A v{{ version }} a legújabb kiadás.                                                                                  |
| `result.available-title`                            | New version available                                                                                      | Új verzió érhető el                                                                                                  |
| `result.behind`                                     | {{ date }} · {{ count }} releases newer                                                                    | {{ date }} · {{ count }} kiadással újabb                                                                             |
| `result.changes`                                    | Changes                                                                                                    | Változások                                                                                                           |
| `result.earlier`                                    | Earlier versions ({{ count }})                                                                             | Korábbi verziók ({{ count }})                                                                                        |
| `result.manual-text`                                | This build ({{ kind }}) can't update itself. Download the new version and replace the current one with it. | Ez a változat ({{ kind }}) nem tud magától frissülni. Töltsd le az új verziót, és cseréld le vele a mostanit.        |
| `result.none-text`                                  | This build is updated elsewhere, for example by the package manager.                                       | Ez a változat máshol frissül, például a csomagkezelővel.                                                             |
| `result.skipped`                                    | v{{ version }} is skipped. The automatic check won't mention it again; Check now still shows it.           | A v{{ version }} kihagyva. Az automatikus keresés erre a verzióra nem szól, a „Keresés most” továbbra is megmutatja. |
| `result.downloading`                                | Downloading v{{ version }}…                                                                                | v{{ version }} letöltése…                                                                                            |
| `result.downloading-sub`                            | {{ percent }}% · {{ transferred }} / {{ total }}                                                           | {{ percent }}% · {{ transferred }} / {{ total }}                                                                     |
| `result.restart-note`                               | After the download the app restarts and installs the update.                                               | A letöltés után az alkalmazás újraindul, és a frissítés települ.                                                     |
| `result.error-title`                                | Check failed                                                                                               | A keresés nem sikerült                                                                                               |
| `status.no-update-available`                        | (added in Task 5)                                                                                          | (added in Task 5)                                                                                                    |
| `code-signing-notice.win32` / `.linux` / `.default` | move the texts of `components.modals.update-available.code-signing-notice.*` here unchanged                | same                                                                                                                 |

Then remove `pages.settings.nav.action.check-for-updates` (check with grep first). The old `components.modals.update-available.*` keys stay until Task 8 deletes the modal.

- [ ] **Step 1: Write the failing tests** (`updates.spec.ts`; provide mocks for `UpdateCheckService` with writable signals, `UpdaterService` with writable signals, `ElectronService`, and `GeneralSettingsFormService` the way `startup.spec.ts` provides it; `NO_ERRORS_SCHEMA` is not used for `markdown` - provide `provideMarkdown()` or stub the component as other specs do; check `git grep -n "markdown" packages/app/src/app --include=*.spec.ts` for the existing pattern)

```ts
it('shows the installed version and install kind', ...)          // text contains 'v2.0.6'; install kind key rendered
it('checks from the Check now button', ...)                       // click updates-check -> check() called
it('disables Check now while checking', ...)                      // checking.set(true) -> button.disabled
it('shows nothing in the result card before the first check', ...) // none of the updates-* states present
it('shows up to date', ...)                                       // result {updateAvailable:false} -> updates-up-to-date
it('shows the error inline with a retry', ...)                    // error 'rate limit' -> updates-error contains it; click updates-retry -> check()
it.each([[0, false], [2, false], [3, false], [5, true]])(
  'with %i releases shows the earlier-versions row: %s', ...)    // releases count -> presence of updates-earlier; first min(3,n) rendered
it('reveals the earlier versions', ...)                           // 5 releases: click updates-earlier -> 5 version headings
it('renders a release with an empty body', ...)                   // body null -> no throw, heading present
it('offers Update now for a self-updating build', ...)            // mode 'self' -> updates-update-now; click -> updateNow()
it('lists the downloads for a portable build', ...)               // mode 'download', platform 'win32', assets .exe/.zip/.AppImage -> 2 asset buttons; click -> openExternalUrl(url)
it('skips the latest version', ...)                               // click updates-skip -> skipLatest()
it('shows the download progress and cancels', ...)                // status 'downloading', progress 46 -> '46'; click updates-cancel -> cancelDownload()
it('shows an updater error inline', ...)                          // status 'error', errorMessage 'boom' -> updates-error contains 'boom'
```

`settings-page.spec.ts`:

```ts
it('has an Updates pane in the help group instead of the check action', () => {
  const help = buildSettingsPageConfig(() => '').groups.find(
    (g) => g.labelKey === 'pages.settings.nav.group.help',
  )!;
  expect(help.entries.map((e) => e.id)).toEqual(['about', 'updates', 'open-logs-folder']);
});
```

- [ ] **Step 2: Run** `cd packages/app && npx ng test --include src/app/pages/settings` - Expected: FAIL.

- [ ] **Step 3: Implement** the component, the config entry, the Startup change and the i18n keys.

- [ ] **Step 4: Run** `cd packages/app && npx ng test --include src/app/pages/settings` - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/pages/settings/updates packages/app/src/app/pages/settings/settings-page.config.ts packages/app/src/app/pages/settings/settings-page.spec.ts packages/app/src/app/pages/settings/settings.interface.ts packages/app/src/app/pages/settings/startup packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: an Updates pane replaces the check-for-updates action"
```

---

### Task 8: Startup toast with Details, menu opens the pane, the modal goes

**Files:**

- Modify: `packages/app/src/app/services/update-command-handler.service.ts`, `.spec.ts`
- Modify: `packages/app/src/app/models/command.model.ts` (remove `UI_UPDATE_AVAILABLE`)
- Modify: `packages/app/src/app/services/ui-command-handler.service.ts`, `.spec.ts` (remove the `UI_UPDATE_AVAILABLE` case and its tests)
- Delete: `packages/app/src/app/modals/update-available/` (all files, `git rm -r`)
- Modify: `packages/app/public/i18n/us.json`, `hu.json`

**Interfaces:**

- Consumes: `UpdateCheckService` (Task 6), the `updates` pane id (Task 7), `ToastService.showText(text, { title, type, category, actions })`, `ToastAction` (`{ label, kind?, onClick }`).
- `UpdateCommandHandlerService` on `UPDATE_CHECK_FOR_UPDATE`, only when `platformService.can('autoUpdate')`:
  - `trigger: 'automatic'` (startup): `check()`; on error a danger toast as today (`services.update-command-handler.error.check-failed-title`, message the error); an available update that is not `latestSkipped()` gets an info toast - title `services.update-command-handler.info.update-available-title` (exists), message the latest tag, `category: 'updates'`, `actions: [{ label: translate('services.update-command-handler.button.details'), kind: 'primary', onClick: () => commandBus.emit({ type: 'UI_OPEN_SETTINGS', pane: 'updates' }) }]`; up to date: nothing.
  - `trigger: 'manual'` (the menu): emit `{ type: 'UI_OPEN_SETTINGS', pane: 'updates' }`, then `check()`; no toasts - the pane shows the result.

- [ ] **Step 1: Write the failing tests** - rewrite `update-command-handler.service.spec.ts` around the new behaviour, keeping its mock style:

```ts
it('shows a Details toast when the startup check finds a new version', ...)
  // toast actions[0].label === 'services.update-command-handler.button.details' (translate mock returns keys, or match the file's convention)
  // actions[0].onClick() emits { type: 'UI_OPEN_SETTINGS', pane: 'updates' }
it('stays silent at startup when up to date', ...)
it('stays silent at startup when the latest version is skipped', ...)
it('shows the failure toast when the startup check fails', ...)
it('opens the Updates pane and checks for the menu item, without toasts', ...)
it('does nothing on a platform without updates', ...)
```

- [ ] **Step 2: Run** `cd packages/app && npx ng test --include src/app/services/update-command-handler.service.spec.ts` - Expected: FAIL.

- [ ] **Step 3: Implement** the handler; remove the command, the `UI_UPDATE_AVAILABLE` case (and its tests) and the modal folder (`git rm -r packages/app/src/app/modals/update-available`). Remove the i18n keys nothing uses any more, checking each with `grep -rn "<key>" packages/app/src packages/electron/src`: `services.update-command-handler.success.*` and the whole `components.modals.update-available` object. Add `services.update-command-handler.button.details` - us `"Details"`, hu `"Részletek"`.

- [ ] **Step 4: Run** `cd packages/app && npx ng test --include src/app/services` - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/services/update-command-handler.service.ts packages/app/src/app/services/update-command-handler.service.spec.ts packages/app/src/app/models/command.model.ts packages/app/src/app/services/ui-command-handler.service.ts packages/app/src/app/services/ui-command-handler.service.spec.ts packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: the startup check offers Details in a toast, the update modal is gone"
```

---

### Task 9: Final check and push

- [ ] **Step 1:** `npx prettier --write packages/app/src packages/electron/src packages/shared/src packages/app/public/i18n` then `git status --short` - commit any formatting-only changes with `#397: formatting`.
- [ ] **Step 2:** `grep -rn "update-available\|UI_UPDATE_AVAILABLE\|check-for-updates'" packages/app/src packages/electron/src` - Expected: only `electron.menu.check-for-updates` (the menu label) and the menu action id `help.checkForUpdates`; nothing else.
- [ ] **Step 3:** `npm run lint` - Expected: exit 0.
- [ ] **Step 4:** `npm test` - Expected: exit 0. Note the passing counts for the report.
- [ ] **Step 5:** `npm run build:electron` - Expected: exit 0.
- [ ] **Step 6:** `git push` - Expected: the branch updates on `origin`.
- [ ] **Step 7:** Report: the commits, the test counts, any ruling you made where this plan was unclear, and anything you could not check on a headless server.
