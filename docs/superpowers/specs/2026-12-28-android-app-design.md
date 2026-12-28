# BitButler on Android - Design

Issues: #410 (the whole Android app), #409 (stage 1, done), #412 (stage 2, done), #414 (stage 3).
Stage 4 gets its own issue; only that one closes #410.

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
  CapacitorHttp always parses `application/json`, so the mobile adapter turns it back into text.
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
2. **Mobile layer (#412).** `packages/mobile` implements `BitButlerAPI` on top of the core. See
   "The mobile layer" below. Covered by unit tests with fake plugins; needs no Android tools.
3. **Android project (#414).** See "The Android project" below. `packages/mobile/android`, app ID `com.enisz.bitbutler`, the mobile build of
   the Angular app, `.torrent` and `magnet:` opening and sharing, back button, pausing polling in
   the background, plain HTTP allowed (servers on a home network rarely have TLS), user-installed
   certificate authorities trusted, Android's automatic backup off, and the cookie handler removed
   (see "Cookies"). A CI job builds a debug APK that can be tried on a phone.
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

## The mobile layer

`packages/mobile` is used as TypeScript sources, like `packages/shared`; only the Angular build
consumes it. The app calls `installBridge()` before it starts. On the desktop that function does
nothing; the `mobile` build configuration replaces the file with one that sets
`window.bitbutler = await createMobileBridge()`, so the desktop bundle contains no Capacitor code.

**Same process, different rules.** On the desktop every call and event crosses a process border,
which copies the data and delivers events later. On the phone the core and the interface share
memory. The core changes its own objects in place (the add queue its jobs, for example), so without
a copy the interface would not notice a change, or would change the core's state. The mobile bridge
therefore copies arguments, results and events with `structuredClone` and delivers events in a
microtask.

**Storage.** One JSON document in Preferences (key `database`) holds the servers and the settings,
kept in memory and written as a whole. An imported configuration is therefore stored completely or
not at all. Passwords are not in it: they go to `@aparajita/capacitor-secure-storage`, key
`password.<server id>`, encrypted with an Android Keystore key.

**HTTP, read from the Capacitor 9.2.1 sources:**

| What the native side does                                                        | What the adapter does                                       |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `application/json` is parsed whatever response type is asked for                 | anything that is not a string goes through `JSON.stringify` |
| a status of 400 or more comes as text, never as base64                           | no base64 decoding from 400 up                              |
| other bodies come as base64 with line breaks when `arraybuffer` is asked for     | always asks for `arraybuffer` and decodes it                |
| several `Set-Cookie` headers are joined with ", "                                | passes the joined string on, the core splits it             |
| header names keep the server's letter case                                       | looks them up case-insensitively                            |
| no status text                                                                   | passes an empty string, the core falls back to `HTTP <n>`   |
| its own multipart writer drops non-ASCII letters from file names                 | builds the body itself and sends it with `dataType: 'file'` |
| errors reject with the Java class name as `code` (`SocketTimeoutException`, ...) | that one becomes `TimeoutError`, every other a `TypeError`  |
| `readTimeout` restarts with every piece of data                                  | also runs its own timer for the whole request               |

**Cookies.** Capacitor's cookie plugin installs a process-wide `java.net.CookieHandler`, even when
the plugin is turned off. It stores every `Set-Cookie` and adds the stored cookies to later requests
by host, whatever the port. The core keeps its own cookie per server, so this would send an old
session after a logout (qBittorrent then answers a login with "Ok." and no cookie, which the core
treats as a failed login) and mix up two servers on one host. JavaScript cannot turn it off. Stage 3
has to call `CookieHandler.setDefault(null)` in `MainActivity` after `super.onCreate()`.

**What the phone does differently:**

- Exporting the configuration or `.torrent` files opens the share sheet instead of a save dialog.
  Import reads a file picked through a file input.
- The `updates` page stays hidden (`autoUpdate` is off on mobile) until stage 4.
- Operating system notifications are not sent, so their settings are hidden.
- The interface reloads after a configuration import. On the phone that restarts the core too, so
  the user signs in again unless automatic login is on.

## The Android project

**Tried before planning.** An untouched Capacitor 9.2.1 template was built around the merged mobile
build in a Linux container (JDK 21, SDK platform 37) and started in an Android 16 emulator on the
laptop. The interface starts and a server with its password is stored. It also showed what the
template gets wrong for us:

| Seen in the emulator                                                          | What stage 3 does                                          |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
| "Cleartext HTTP traffic to ... not permitted"                                 | a network security configuration that allows it            |
| Capacitor writes the arguments of every plugin call, passwords too, to logcat | `loggingBehavior: 'none'`                                  |
| the back button does nothing                                                  | the app decides what is on top, see below                  |
| the system bars are white whatever the theme is                               | the page draws behind them and sets the color of the icons |

**Opened and shared items.** The App plugin reports the address of a `VIEW` intent but nothing of a
`SEND` one, so a small Java plugin of our own (`OpenedItems`) reads both. It only hands over what it
got: files as name and content, and text. It keeps them until JavaScript takes them, so nothing is
lost while the interface starts, reloads or shows the login page. Deciding what a text means is
left to TypeScript, where it is tested. It reads `content:` addresses only, and none of our own file
provider: another app must not be able to make BitButler open its own private files.

Files become torrent drafts, as on the desktop, and wait until the user is signed in. Their content
stays in the memory of the mobile layer under a made-up path (`opened/<uuid>/<name>`), which is what
the add queue reads. Links have no counterpart on the desktop, so the contract gets
`window.onOpenLinks`; they open the add dialog with the link field filled in.

**Back button.** The contract gets `window.onBack(handler)`: the handler says whether it closed
something, and if not, the app goes to the background as Android apps do. In the interface a stack
(`BackService`) holds what is open; whatever opened last is asked first. A dialog gets the Escape
key, so back follows the rules each dialog already has for unsaved changes and running operations.

**Background.** The core's poller can be suspended. While it is, no poll and no tick runs, for the
torrent list and the peers alike. When the app comes back every loop polls at once, and the two
minutes of trying to reconnect start over: the time spent in the background does not count.

**System bars.** `viewport-fit=cover` lets the page draw behind them, and the full-height surfaces
add the insets as padding. On a WebView older than 140 the insets are wrong, and Capacitor pads the
whole page by itself; there the bars keep Android's own color.

**Security.** Plain HTTP is allowed and user-installed authorities are trusted, because servers on a
home network need them. Backup and device transfer are off: the passwords' key cannot leave the
phone, so a restored copy would be useless.

**Debug build.** It installs as "BitButler Debug" (`com.enisz.bitbutler.debug`) next to a later
release. It is signed with a debug key kept in the repository; otherwise every CI run would make its
own key and a new build could only be installed after uninstalling the old one with its data. That
key protects nothing and never signs a release.

## To be tried in the emulator in stage 3

- That removing the cookie handler works: log out and in again, and two servers on one host.
- The HTTP table above: timeout, unreachable host, wrong password, a `.torrent` with an accented name.
- That qBittorrent accepts the `Referer` and `Origin` we send.
- How fast a large `sync/maindata` answer gets through the native bridge.
- That the share sheet can open the exported files (they are in the app's cache folder).

The owner tries the APK of the pull request on a real phone before merging.

## Left to the builder

- File boundaries inside `packages/core` beyond those the plan names.
- The minimum Android version: whatever the Capacitor version in use requires (9: Android 8, API 26).
