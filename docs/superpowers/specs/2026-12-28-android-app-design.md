# BitButler on Android - Design

Issues: #409 (stage 1, shared core), #410 (the Android app, stages 2-4).

## Intent

The interface became mobile first so that one code base can serve the desktop and the phone. This
design turns that into a real Android app. The qBittorrent logic that lives in the Electron main
process today has to run on the phone too, so it moves into a package that both platforms use.
Nothing is copied: neither the interface nor the logic.

## Goals

- One Angular app (`packages/app`) and one qBittorrent core (`packages/core`) for every platform.
- An Android app that manages servers and torrents, edits the settings, shows the server log and
  adds torrents from `.torrent` files and magnet links, also when another app opens or shares them.
- An APK on the GitHub releases page, updatable over the installed version.
- The desktop app (Windows, Linux) behaves exactly as before.

## Non-goals

- iOS, iPadOS and the Google Play store.
- Notifications or polling while the app is in the background. The first version stops polling in
  the background and refreshes when it is opened again.
- Torrent archives (`.bbe`), local folders, path mappings, tray and native menu on Android. The
  interface already hides them when the platform is `mobile`.
- Accepting invalid TLS certificates. The desktop app rejects them too.

## Anti-goals

- A second implementation of a rule (error mapping, re-login, start/stop fallback, add queue).
- Desktop behavior or stored data changing because of the refactor.
- Passwords stored in plain text on the phone.

## Approaches

**How the logic gets to the phone**

1. **A shared workspace package (chosen).** The core holds the logic and asks the running app for
   what differs (HTTP, stored servers, files, events). One refactor up front, one place for fixes.
2. A copy of the logic in the mobile layer. Faster to start, then every fix is made twice.
3. A small server on the NAS that the phone talks to. Needs hosting and a login of its own, and the
   app would no longer connect to any qBittorrent directly.

**What wraps the app on Android**

1. **Capacitor 9 (chosen).** It runs the existing Angular build in the Android WebView, and its
   native HTTP client lets the app set the `Cookie`, `Referer` and `Origin` headers qBittorrent
   needs. File, share, preference and app lifecycle plugins are official; native code of our own
   can be written in Kotlin or Java.
2. Tauri 2. It also wraps a web build and supports Android, but it adds a Rust toolchain, those
   headers need its `unsafe-headers` build flag, and its mobile side is younger. It would make
   sense if the desktop app moved off Electron as well.
3. React Native, Flutter, NativeScript or native Kotlin. The interface would be written again and
   maintained twice, which is what the mobile-first work was meant to avoid.
4. An installable web page (PWA). The browser does not let a page set those headers or read
   qBittorrent's answers from another origin, so it cannot talk to a server directly.

Stage 1 does not depend on this choice.

## Architecture

```
                packages/app (Angular)
                        |
                window.bitbutler (BitButlerAPI)
               /                               \
  Electron preload + ipcMain             mobile layer (stage 2)
               \                               /
                packages/core (@bitbutler/core)
                        |
                   CorePlatform
               /                               \
  fetch, SQLite + safeStorage, fs      CapacitorHttp, Preferences + Keystore, Filesystem
```

`CorePlatform` is the only seam. The exact interface is in the stage 1 plan. Its rules:

- **HTTP:** one `send(request)`. The body is a form or a list of multipart parts, never a library
  object. An unreachable host rejects with a `TypeError` and a timeout with an error named
  `TimeoutError`, as `fetch` does; the error mapping relies on that.
- **Text is text:** the adapter returns the response as it came. The core parses JSON.
  CapacitorHttp parses `application/json` by itself, so the mobile adapter asks for the raw bytes
  and decodes them.
- **Servers:** reading a server or its connection info is synchronous (the desktop menu and the
  start/stop choice need it); reading a password is asynchronous. The mobile layer loads its server
  list into memory before the interface starts.
- **Events:** the core reports poll events, add jobs, session changes and the server state. The
  desktop turns them into IPC messages, menu and tray updates.

The core uses no Electron, no `node:` modules and no `Buffer`. The compiler settings and a lint
rule enforce it.

**Packaging, tried on a throwaway branch:** Electron's compiled files keep
`@bitbutler/core/...` imports, so the core is compiled to `packages/core/dist` and listed in the
root `dependencies`. electron-builder then puts it into `app.asar`, and it was loaded from there.
Unit tests resolve the package to its sources through an alias, so no build is needed before them,
and `vi.mock('@bitbutler/core/...')` also reaches imports inside the core.

## Stages

Each stage is one branch and one PR. The plan of a stage is written when the previous one is done,
against the interfaces that really exist by then.

1. **Shared core (#409).** `packages/core`, the Electron adapter, no visible change.
2. **Mobile layer.** `packages/mobile` implements `BitButlerAPI` on top of the core and is installed
   as `window.bitbutler` before `initRendererLogger()` runs in `packages/app/src/main.ts`. Servers
   and settings go to Preferences, passwords to a store backed by the Android Keystore. Covered by
   unit tests with fake plugins; needs no Android tools.
3. **Android project.** `packages/mobile/android`, app ID `com.enisz.bitbutler`, the mobile build of
   the Angular app, `.torrent` and `magnet:` opening and sharing, back button, pausing polling in
   the background, plain HTTP allowed (servers on a home network rarely have TLS), user-installed
   certificate authorities trusted. A CI job builds a debug APK that can be tried on a phone.
4. **Release and update.** The release workflow builds and signs the APK and attaches it to the
   GitHub release. The app checks the releases as the desktop does, downloads the APK and hands it
   to Android's installer.

## Signing

No purchased certificate is needed. Android requires every APK to be signed, but accepts a key we
generate ourselves for free with `keytool`. The keystore and its passwords are stored as GitHub
Actions secrets, never in the repository. The same key must sign every release: Android refuses an
update signed with another one, so losing the key means users have to uninstall the app first. The
key therefore needs a backup outside GitHub, made by the owner.

Known risk: Google is introducing developer verification for apps installed outside its store. It
starts in a few countries and is announced to go worldwide in 2027. Check the state of it in
stage 4.

## To be tried on a real device in stages 2-3

- What CapacitorHttp rejects with on a timeout and on an unreachable host; the adapter turns it into
  the two errors above.
- That the session cookie arrives in `Set-Cookie` and that qBittorrent accepts the `Referer` and
  `Origin` we send.
- How fast a large `sync/maindata` answer gets through the native bridge.
- `parse-torrent` in the WebView: it imports `path` and `fs`, which the bundler has to replace.

## Left to the builder

- File boundaries inside `packages/core` beyond those the plan names.
- The secure storage plugin: `@aparajita/capacitor-secure-storage` 9 is the first candidate; check
  that it is maintained when stage 2 is planned.
- The minimum Android version: whatever the Capacitor version in use requires.
