# Updates pane and settings without a server

Part of #397 (mobile-first redesign).

## Intent

"Check for updates" is today a settings action that opens a toast or a modal, and settings are out of reach
until the user signs in to a server. The user wants an Updates pane that keeps the version, the search and
its result in one place, and wants the app-level settings reachable before signing in, so the startup
update toast can lead somewhere even on the login screen.

## Goals

- An **Updates** pane in the Help group, built from the approved mockup: installed version card, search
  card, result card.
- The startup automatic check reports a newer version with a toast that has a **Details** button
  ("Részletek"), which opens the Updates pane. The update modal goes away.
- Settings open without a signed-in server, showing only the app-level panes.
- A route guard keeps the server-bound routes closed without a server.

## Non-goals

- Android APK download and install (part of the later Capacitor work; the pane's structure allows it).
- Google Play, App Store and anything Apple: iOS is out of scope.
- Saved views and other settings panes.

## Part A - settings without a server

- **Entry:** a gear button on the login page opens `/pages/settings`. The Electron Help menu's "Check for
  updates" also works before signing in and opens the Updates pane.
- **Settings page without a server:**
  - the "Current server" group (every pane with `requiresPreferences`) is hidden;
  - the server-bound actions and items (disconnect, the backup pane's Torrents card already handles no
    server) are hidden or disabled;
  - the back button goes to `/login` instead of the torrent list.
- **Route guard:** a functional `canActivate` that needs a signed-in server.
  - `/pages/torrent-list` without a server → `/login`.
  - A server-bound settings pane (`requiresPreferences`) without a server → `/pages/settings` (the menu).
  - App-level panes and the settings menu stay open.
  - Reason: Electron has no address bar, but routes are still reached by commands, toasts, the menu,
    notifications and later Android deep links and the back gesture; the guard is the one place that
    keeps them consistent.
- **Electron menu:** the app-level items that make sense before signing in are enabled (Help menu
  already is). Which items exactly is left to the builder, by the rule "does it need a server".

## Part B - Updates pane

- **Pane:** replaces the `check-for-updates` action in the Help group. Shown where the platform can update
  (desktop for now).
- **Installed version card:** version, release date, install kind (Windows installer, AppImage, deb, rpm,
  portable, zip).
- **Search card:**
  - the "automatic check on startup" switch, moved here from the Startup pane;
  - last checked time (my call: kept in memory for the session, "not checked yet" before the first check);
  - "Check now" button, disabled while checking or downloading.
- **Result card**, one of:
  - up to date: "Up to date, v2.0.6 is the latest" (no toast for a search started here);
  - new version: version, date, how many releases newer, a "Changes" section, "Skip" and the install
    action. The Changes section lists the versions one under another as open sections (version, date,
    notes, a thin divider between them), like the rows of the other cards - no accordion: the page has the
    room the modal did not. The newest 3 versions are always fully shown; older ones sit behind one
    "Earlier versions (N)" row that opens them all;
  - downloading: progress, size, "Cancel"; after the download the app restarts as today;
  - error: inline message with retry.
- **Update mode** replaces the yes/no `autoUpdate` decision for the action:
  - `self` (NSIS, AppImage, deb, rpm): "Update now" plus the SmartScreen notice where it applies;
  - `download` (portable, zip, other): the asset list for this OS, "Skip";
  - `store` and `none` are named for later (Android/Play) and not built now.
    The main process already decides whether self-update is supported; it reports the mode and the install
    kind instead of only `supported`.
- **State** lives in a service (the existing updater service grows to hold the last check result), so the
  pane shows what the startup check found.
- **Startup check:** when a newer, not skipped version is found, an info toast "New version available"
  with the tag as message and a "Details" action that navigates to `/pages/settings/updates`. Up to date
  on startup stays silent, as today.
- **Menu "Check for updates":** navigates to the pane and starts a search.
- The update modal and its strings are removed; what it showed lives in the pane.

## Approaches considered

1. **Pane plus toast, modal removed (chosen).** One place for version, search and result; works the same on
   desktop and later Android.
2. **Keep the modal, add the pane.** Two places showing the same release notes and actions; rejected.
3. **Settings stay login-only, toast opens the modal before login.** Avoids Part A but keeps the modal and
   leaves app settings unreachable before login; rejected.

## Left to the builder

- Exact strings (Hungarian and English), following the mockup.
- Whether the last checked time is shown as a relative time.
- How the guard reads "server-bound" (from the pane config's `requiresPreferences` is preferred).
