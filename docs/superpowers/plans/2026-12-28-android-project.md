# Android Project Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Android app that can be installed as a debug APK, opens and shares torrents, handles the back button and rests in the background (#414).

**Architecture:** `packages/mobile/android` is Capacitor's template with one Java plugin and the settings the design names. Everything that decides something is TypeScript: the mobile layer turns native events into the `window.bitbutler` contract, and the interface reacts to that.

**Tech Stack:** Capacitor 9.2.1, Java 21, Gradle 9.8 / AGP 9.4, Android SDK platform 37 (minimum 26), Angular 22, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-android-app-design.md`, section "The Android project"

## Global Constraints

- App ID `com.enisz.bitbutler`, name `BitButler`; debug builds `com.enisz.bitbutler.debug`, `BitButler Debug`.
- The desktop app behaves as before. New contract methods never fire there.
- No password, cookie or link in a log, on either side.
- Every new text in `us.json` and `hu.json`. Hyphen, never an em dash. No Claude attribution.
- Commits `#414: ...`, files added by path. Targeted specs and lint per task, the full `npm test` once in Task 8.
- `android/` keeps the template's generated files as `cap sync` writes them; web assets are not committed.

## Review Focus

1. A torrent is opened while BitButler is closed or on the login page: it appears after signing in, once (Tasks 2, 3).
2. Android recreates the activity, or the app is opened from the recent apps: the old intent is not handled again (Task 2).
3. Back with several things open (dialog over a sheet over a selection): only the top one closes (Task 4).
4. The phone was asleep for an hour while reconnecting: it must reconnect, not give up at once (Task 5).
5. Another app sends something that is not a torrent, is huge or cannot be read: a clear message, no crash (Tasks 2, 3).

---

### Task 1: The Android project builds and starts

**Files:**

- Create: `packages/mobile/capacitor.config.json`, `packages/mobile/android/**` (`npx cap add android`)
- Create: `android/app/src/main/res/xml/network_security_config.xml`, `res/xml/data_extraction_rules.xml`, `android/app/debug.keystore`, icon and splash resources
- Modify: `android/app/build.gradle`, `AndroidManifest.xml`, `MainActivity.java`, `res/values/*.xml`
- Modify: `packages/mobile/package.json`, root `package.json`, `.gitattributes`, `.prettierignore`, `packages/app/angular.json`

**Interfaces:**

- Produces: `npm run build:android` (mobile build, then `cap sync android`); `./gradlew assembleDebug` makes `app/build/outputs/apk/debug/app-debug.apk`; package `com.enisz.bitbutler`.

- [ ] **Step 1:** Add `@capacitor/android` as a dependency and `@capacitor/cli` as a dev dependency of `packages/mobile`, script `"sync": "cap sync android"`, root script `build:android`. Config: `appId`, `appName`, `webDir: "../../dist/mobile/browser"`, `loggingBehavior: "none"`, `plugins.SystemBars.initialViewportFitValueHint: "cover"`. Run `cap add android`; delete the two example tests.
- [ ] **Step 2:** Manifest: `allowBackup="false"`, `dataExtractionRules` (every domain excluded from cloud backup and device transfer), `networkSecurityConfig` (`cleartextTrafficPermitted="true"`, trust anchors `system` and `user`). `file_paths.xml`: only the cache path.
- [ ] **Step 3:** `MainActivity`: after `super.onCreate()`, `CookieHandler.setDefault(null)` with a comment that names the reason.
- [ ] **Step 4:** `build.gradle`: `versionName` from the root `package.json` through `JsonSlurper`, `versionCode = major * 10000 + minor * 100 + patch`; debug build type with `applicationIdSuffix ".debug"`, its own app name and the committed debug keystore (`androiddebugkey`, password `android`).
- [ ] **Step 5:** Launcher icons (adaptive, with the logo inside the safe zone on the login page's beige) and the splash from `packages/app/public/bitbutler.png`, made once with `npx @capacitor/assets` and committed; the tool does not become a dependency.
- [ ] **Step 6:** `.gitattributes`: `*.jar`, `*.keystore` binary, `*.bat` CRLF. `.prettierignore`: `packages/mobile/android`. No source maps in the mobile build.
- [ ] **Step 7:** Build in the container, install in the emulator. Expected: the login page; adding the test server on `http://10.0.2.2:<port>` and signing in works; `adb logcat` does not contain the password.
- [ ] **Step 8:** Log out and in again, then two servers on one host with different ports. Expected: both sign in, each keeps its own session.
- [ ] **Step 9:** Commit `#414: add the Android project`.

### Task 2: Opened and shared items reach the mobile layer

**Files:**

- Create: `android/app/src/main/java/com/enisz/bitbutler/OpenedItemsPlugin.java`
- Create: `packages/mobile/src/opened-items.ts`, `opened-items.spec.ts`
- Modify: `AndroidManifest.xml`, `MainActivity.java` (register before `super.onCreate()`), `packages/mobile/src/bridge.ts`, `index.ts`, `torrents.ts`, `testing/fake-plugins.ts`, `bridge.spec.ts`
- Modify: `packages/shared/src/ipc.types.ts`, `packages/electron/src/preload.ts`, `packages/app/src/test-setup.ts`

**Interfaces:**

- Produces, in `BitButlerAPI['window']`: `onOpenLinks(callback: (links: string[]) => void): () => void` (desktop: never fires).
- Produces: `interface OpenedItemsPlugin { take(): Promise<{ files: { name: string; data?: string; error?: string }[]; texts: string[] }>; addListener(event: 'opened', listener: () => void): Promise<unknown> }`; `linksIn(text: string): string[]`; `createOpenedItems(plugin): { window: Pick<BitButlerAPI['window'], 'setOpenFilesEnabled' | 'onTorrentDrafts' | 'onOpenLinks'>; read(path: string): Uint8Array | undefined; forget(path: string): boolean }`.

- [ ] **Step 1:** Specs for `linksIn`: a magnet link alone; one inside a sentence; `http(s)` addresses; two links on two lines; the same link twice gives one; plain text gives `[]`.
- [ ] **Step 2:** Specs for `createOpenedItems`: nothing is taken before `setOpenFilesEnabled(true)`; enabling takes what waited; an `opened` event takes again only while enabled; two events at once hand every item over once; a file becomes a draft with `originalPath` `opened/<uuid>/<name>` and `read(path)` gives its bytes; a file with `error`, or one that is no torrent, becomes a draft with `error`; a text without a link is reported as a draft error, not dropped.
- [ ] **Step 3:** Run them, see them fail, implement, see them pass.
- [ ] **Step 4:** `bridge.ts`: the core's `files.read` and `files.delete` ask `read` and `forget` first; `torrent.deleteFile` answers `{ ok: true }` for an opened path. Specs for both, and one that enqueues an opened file.
- [ ] **Step 5:** Java plugin. `load()` and `handleOnNewIntent` collect; `take()` returns and empties the list; the event carries no data. `VIEW`: `content:` is a file, `magnet:` a text. `SEND`, `SEND_MULTIPLE`: `EXTRA_STREAM`, else `EXTRA_TEXT`. Skip an intent with `FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY` and one that was handled (mark it with an extra and `setIntent`). Refuse other schemes and authorities that start with our package name. Read off the main thread, at most 20 MB a file, 50 files an intent; the name comes from `OpenableColumns.DISPLAY_NAME`.
- [ ] **Step 6:** Intent filters: `VIEW` + `BROWSABLE` `magnet`; `VIEW` `content` with `application/x-bittorrent`, and with `application/octet-stream` when the path ends in `.torrent`; `SEND` `application/x-bittorrent`, `application/octet-stream`, `text/plain`; `SEND_MULTIPLE` the two file types.
- [ ] **Step 7:** Run the mobile, electron and app type checks and the touched specs. Commit `#414: read torrents and links opened from other apps`.

### Task 3: The interface adds opened items

**Files:**

- Modify: `packages/app/src/app/services/open-files.service.ts`, `app.ts`, `services/ui-command-handler.service.ts`, `modals/add-torrent/add-torrent.ts`, their specs, `public/i18n/us.json`, `hu.json`

**Interfaces:**

- Consumes: `window.onOpenLinks`, drafts with `error`.
- Produces: `OpenFilesService.pendingLinks: Signal<string[]>`, `takeLinks(): string[]`; `AddTorrent` input `links: string[]`.

- [ ] **Step 1:** Specs: links that arrive wait until the torrent list is loaded, then `UI_ADD_TORRENT` with `mode: 'link'` goes out; the dialog's link field holds them, one per line; links that arrive while an add dialog is open wait until it closes; opened files and links together open one dialog after the other.
- [ ] **Step 2:** Spec: a draft with an error shows a danger toast (title "Failed to Open Torrent" / "Nem sikerült megnyitni a torrentet", message `"<name>": <error>`) and opens no dialog on the phone. The desktop keeps what it does today for a broken file.
- [ ] **Step 3:** Fail, implement, pass, lint. Commit `#414: add torrents and links opened from other apps`.
- [ ] **Step 4:** Emulator: `am start` with a magnet link, a `.torrent` from the Files app and a shared text; each while the app is closed, on the login page and signed in; then rotate the phone and reopen the app from the recent apps. Expected: one dialog per item, none a second time.

### Task 4: Back button

**Files:**

- Create: `packages/app/src/app/services/back.service.ts`, `back.service.spec.ts`
- Modify: `packages/shared/src/ipc.types.ts`, `preload.ts`, `test-setup.ts`, `packages/mobile/src/bridge.ts` + spec
- Modify: `app.ts`, `services/modal-launcher.service.ts`, `services/context-menu.service.ts`, `components/bb-bottom-sheet/bb-bottom-sheet.ts`, `pages/main/main.ts`, `pages/main/phone-top-bar/phone-top-bar.ts`, `pages/settings-shell/settings-shell.ts`, their specs

**Interfaces:**

- Produces, in `BitButlerAPI['window']`: `onBack(handler: () => boolean): () => void`, true when something was closed (desktop: never fires). The mobile layer calls `App.minimizeApp()` on false or without a handler.
- Produces: `BackService.push(close: () => void): () => void` (returns the removal), `BackService.back(): boolean`.

- [ ] **Step 1:** `BackService` specs: an empty stack gives false; the last one pushed is called, and only that one; a removed one is not called; removing from the middle keeps the order; an entry stays until its owner removes it (a dialog may refuse to close).
- [ ] **Step 2:** Bridge specs: `backButton` calls the handler; false minimizes, true does not; a handler that throws counts as true and is logged.
- [ ] **Step 3:** Fail, implement both, pass.
- [ ] **Step 4:** Register the owners, each with a spec: bottom sheet and drawer while open, context menu while attached, selection mode (`clearSelection`), an open search field (`clearSearch`), the settings shell (a pane in the narrow layout goes to the menu, otherwise `back`), and every dialog in `ModalLauncherService.open`.
- [ ] **Step 5:** A dialog's entry sends a bubbling, cancelable `keydown` Escape to the focused element inside the dialog, or to its window. Specs with the real ng-bootstrap modal: it closes; one with `isBusy()` stays; the add dialog with two files goes to the next file; an open ng-select closes first.
- [ ] **Step 6:** Lint, commit `#414: handle the back button`. Emulator: dialog over settings over the list, back three times, then the launcher shows and the app comes back signed in.

### Task 5: Rest in the background

**Files:**

- Modify: `packages/core/src/qb/poller.ts` + spec, `packages/mobile/src/bridge.ts` + spec

**Interfaces:**

- Produces: `setSuspended(value: boolean): void` in `@bitbutler/core/qb/poller.js`. The bridge calls it from `appStateChange` with `!isActive`.

- [ ] **Step 1:** Poller specs with fake timers: suspended, no request and no `tick` for the list and the peers; resuming polls both at once; the interval then runs as configured; a loop started while suspended waits and loads on resuming; resuming a paused loop does not poll it.
- [ ] **Step 2:** Spec: reconnecting, suspended for an hour, resumed, the first poll fails: `reconnecting` stays, no `gave-up`; two more minutes of failures then give up.
- [ ] **Step 3:** Fail, implement, pass. `resetPoller()` clears the flag. Commit `#414: stop polling in the background`.
- [ ] **Step 4:** Emulator: home button for a minute, count the requests in the test server's log. Expected: none, then one right after returning.

### Task 6: System bars

**Files:**

- Create: `packages/mobile/src/system-bars.ts`, `system-bars.spec.ts`
- Modify: `packages/mobile/src/index.ts`, `packages/app/src/index.html`, `styles.scss`, `pages/main/main.scss`, `pages/settings-shell/settings-shell.scss`, `pages/login/login.scss`

**Interfaces:**

- Produces: `followTheme(root: HTMLElement, bars: Pick<SystemBarsPlugin, 'setStyle'>): () => void`, watching `data-bs-theme` with a `MutationObserver`: `dark` sets `SystemBarsStyle.Dark`, `light` sets `Light`.

- [ ] **Step 1:** Specs: sets the style at once and on a change; the same value again does nothing; a rejected call is logged, not thrown. Fail, implement, pass.
- [ ] **Step 2:** `viewport-fit=cover`; top, left and right insets as padding on the main shell, the drawer, the settings, the login page and `.modal-fullscreen .modal-content`. `100vh` on the login page becomes `100dvh`. The insets are 0 on the desktop.
- [ ] **Step 3:** Emulator, once with the Android 16 image (WebView 133, Capacitor pads) and once with an Android 17 image (WebView 140 or later, the page pads): portrait and landscape, light and dark, keyboard open in a full-screen dialog. Expected: nothing under the bars, readable icons, no double gap.
- [ ] **Step 4:** Check the desktop login page, list and settings for unchanged screenshots. Commit `#414: keep clear of the system bars`.

### Task 7: Debug APK in the pull request checks

**Files:**

- Modify: `.github/workflows/bitbutler-pr.yml`, `CLAUDE.md`

- [ ] **Step 1:** Job `[6c/6] Android Debug APK` on `ubuntu-latest`, after `compile-check` and under its condition: Node 24, `npm ci`, `actions/setup-java` (Temurin 21), Gradle cache, `npm run build:android`, `./gradlew assembleDebug`, upload `bitbutler-debug-apk` for 7 days. `gradlew` is committed as executable.
- [ ] **Step 2:** `CLAUDE.md`: the Android project, `build:android`, `OpenedItems`, `onOpenLinks`, `onBack`, `BackService`, `setSuspended`; the sentence "there is no Android project yet" goes.
- [ ] **Step 3:** Commit `#414: build a debug APK in the pull request checks`.

### Task 8: Whole check

- [ ] **Step 1:** `npm run lint`, `npm test`, `npm run build:ui`, `npm run build:mobile`. Expected: clean, no warnings.
- [ ] **Step 2:** The packaged desktop app (`npx electron-builder --win dir`) starts with a temporary profile and contains no `capacitor` file.
- [ ] **Step 3:** Emulator, against a throwaway qBittorrent: the design's list "To be tried in the emulator", with 2000 torrents for the speed of `sync/maindata`, and a password that is not in logcat.
- [ ] **Step 4:** One review of the whole branch with the Review Focus above. Fix the findings test first. Push.
- [ ] **Step 5:** After the owner agrees: `#414: removed spec and plan`, push, PR with `Fixes #414`. The owner tries its APK on a phone before merging.
