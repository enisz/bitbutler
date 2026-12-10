# Mobile torrent details, phone context and platform-only phone UI - design

Issue: #397 (responsive mobile UI). Builds on the work already on branch `397-responsive-mobile-ui-redesign`.

## Intent

The owner found qBitController, an Android qBittorrent client, and wants BitButler's phone experience to feel like
it: a torrent detail view that works as a full screen page, a header that tells you which server you are on and how
it is doing, and a drawer that lets you switch servers. While reviewing the current torrent details modal in a
narrow window, several layout breaks surfaced (overflowing hero tiles, three-column grids crushed to unreadable
widths, dense header). Those are fixed here too, because they are part of the same mobile optimisation.

At the same time the phone UI becomes a mobile-platform-only thing: a desktop install never shows it and never loads
its code, however narrow the window.

## Goals

1. The phone UI (card list, drawer, phone action bar) is chosen by platform only. Desktop never shows it.
2. The phone UI code is not loaded on desktop.
3. The torrent details modal on mobile platform is always full screen, with a clean header (title and close only),
   scrollable tabs, and the footer actions in a bottom sheet.
4. The General tab's hero card, key-value cards and multi-column grids adapt to the available width, on phone and in
   a narrow desktop window alike.
5. The Trackers and Peers tabs on phone show qBitController-style cards.
6. The phone main header shows the active server name and free disk space, plus a global speed line.
7. The phone drawer lets the user switch servers.

## Non-goals

- The Content tab file tree (`bb-file-tree`) on phone. The owner wants to come back to it later, on this issue.
- The Android back button closing the modal. It belongs to the Capacitor shell, which does not exist yet.
- Search, RSS, Logs or a bottom navigation bar like qBitController's. BitButler has no such features.
- Changing how the torrent details open: no new route, the `UI_OPEN_TORRENT_DETAILS` command flow stays.
- Removing the phone code from the desktop installer (would need separate desktop and mobile builds).

## Anti-goals

- A desktop user ends up with a phone-style layout or downloads the phone chunk.
- Information becomes hidden behind horizontal scrolling (the hero tiles must all stay visible).
- Desktop at normal widths looks different from today.

## Constraints

- Angular 22, zoneless, signals; ng-bootstrap modals; Bootstrap 5.
- Platform comes from `PlatformService` (`window.bitbutler.appPlatform` from Electron's `BB_WINDOW_MODE`, otherwise
  the build-time `environment.appPlatform`; the `mobile` Angular configuration swaps in `environment.mobile.ts`).
- Toast, i18n (`us.json`, `hu.json`), lint (zero warnings) and commit rules from `CLAUDE.md` apply.
- Existing reusable pieces: `app-bb-bottom-sheet`, `app-bb-select-list`, the phone "More" sheet entries
  (`phone-more.utils.ts`), `PhoneListStateService`.

## Approaches

**Torrent details on phone**

- _Full screen modal (chosen, owner's idea)._ Keep the ng-bootstrap modal; force `fullscreen: true` on mobile
  platform and restyle the inside. No change to command flow, guards or close/dirty handling. The modal already opens
  with `fullscreen: 'md'`, so below 768px it is already full screen today.
- _Separate route._ A real page with router back navigation. Would mean rewriting `UI_OPEN_TORRENT_DETAILS`, the
  dirty-state `canDeactivate` handling and the auto-close on delete, for nothing the full screen modal does not give.

**Hero tiles in a narrow space**

- _Width-adaptive grid (chosen)._ 4 tiles in one row when wide, 2x2 when narrower, 1 column when very narrow. All
  information stays visible.
- _Horizontal scroll._ Rejected: it hides tiles with no affordance (Share ratio was half-visible in the owner's
  screenshot) and nested horizontal scrolling on a vertically scrolling page is awkward on touch.

**Keeping the phone code off desktop**

- _`@defer` around `PhoneMain` (chosen)._ The phone UI lands in its own lazily loaded chunk that desktop never
  requests. Cheap, and works with the runtime platform switch used by `start:phone`.
- _Separate desktop/mobile builds._ Would also drop the chunk from the installer, but needs build plumbing and breaks
  the single-build `start:phone` dev mode. Not worth it now.

## Design

### 1. Phone UI only on mobile platform

- `ViewportService.layout`: on mobile platform it is always `phone`, at every width, tablets included (owner's
  decision: mobile devices are touch input, the tablet layout is the mouse-driven desktop UI). On desktop it is never
  `phone`: the width picks `tablet` (below 1200px) or `desktop`. The `PHONE_MAX_WIDTH` media query is no longer used
  for the layout decision. So `start:tablet` (mobile platform, 900px) shows the phone UI.
- Because mobile always means phone layout, every phone-only piece in this spec (modal header, tabs, footer,
  tracker/peer cards) can be gated on `isPhone()`.
- `Main`: the phone branch becomes `@defer (when isPhone()) { <app-phone-main /> }`. `PhoneMain` must not be
  referenced eagerly anywhere else (the `imports` entry is fine; Angular splits deferred dependencies). No
  placeholder is needed beyond an empty one; the chunk loads instantly from disk.
- Other phone-only components that are currently picked by `isPhone()` inside shared components (`app-peers-list`,
  `app-trackers-list`, settings shell drill-down) keep working because `isPhone()` is now simply false on desktop.
  Wrapping those in `@defer` as well is the builder's call.
- Electron: the main `BrowserWindow` gets `minWidth: 768` in desktop window mode only. `BB_WINDOW_MODE=phone` and
  `tablet` dev windows get no minimum. This is an experiment: the owner will try it and judge the value.
- The desktop window's unmaximized default size goes from 600x750 to 768x750 to match the minimum (my call). The
  desktop window still opens maximized (`main.ts`), so first launch is unchanged.
- The previous spec's call "a narrow window on desktop keeps the phone-style layout" is reversed by this one.

### 2. Torrent details modal on mobile platform

- `UI_OPEN_TORRENT_DETAILS`: `fullscreen: platform.isMobile ? true : 'md'`.
- **Header (phone layout):** only the torrent name and the close button. The state dot, the hash chip and the
  size/added line are hidden. Everything removed is already on the General tab (state in the hero card, total size,
  added on, info hash v1/v2 with copy). Desktop header unchanged.
- **Tabs (phone layout):** one line, never wraps; horizontally scrollable with the scrollbar hidden; the active tab
  is scrolled into view when selected (and on open). Desktop unchanged.
- **Footer (phone layout):** the Control, Files, Manage, Limits and Maintenance dropdowns are replaced by one
  "Actions" button that opens an `app-bb-bottom-sheet`. The sheet lists the same actions, grouped under the same
  group names as section headers, in the style of the torrent list "More" sheet. The Delete button stays next to
  it. The Close button is hidden (the header X closes). Same actions, same disabled states, same command emits as
  the dropdowns: the source of truth for the action list should be shared, not duplicated.
- The dirty-state guard (`beforeDismiss` -> `canDeactivate`) keeps working for the header X.

### 3. General tab layout (all platforms, width-driven)

These are CSS changes in `general.scss` driven by the width of the card (container queries), so a phone and a
narrow desktop modal get the same result and wide desktop stays as today.

- **Hero card**
  - `.bb-hero-kpis`: from fixed `repeat(4, 1fr)` to a grid that gives 4 columns when wide, 2x2 when narrower and
    1 column when very narrow. All four tiles always fully visible.
  - Tile secondary lines ("8.3 MB downloaded · No Limit") wrap instead of being cut.
  - `.bb-hero-top`: when narrow, the state text moves under the percentage and may wrap to several lines.
- **Key-value rows** (`.bb-rows`, the Torrent card, currently `150px 1fr`): when narrow, label above value, one pair
  per block. Long values (paths, names) wrap at sensible points.
- **Cell grids** (`.bb-cells`, the Transfer and Information cards, currently `repeat(3, 1fr)`): 3 columns when wide,
  2 when narrower, 1 when very narrow. Values never break mid-word in a way that splits numbers or dates
  ("2026-1 / 2-05"); a date and its relative time stay readable.
- The Options card already collapses to one column; leave it.
- No horizontal scrollbar on the modal body at any width.
- Exact breakpoints (container widths) are the builder's call; aim for "no tile or cell narrower than its content
  needs".

### 4. Trackers and Peers cards (phone layout)

Replace the compact rows in `trackers-list` and `peers-list` with cards in the qBitController style. Keep the
existing loading and empty messages.

Tracker card:

```
┌────────────────────────────────┐
│ https://torrent.ubuntu.com/... │  url, wraps
│ Working                        │  status, coloured as today
│ ────────────────────────────── │
│ 1270    52      1      3410    │  icon above each value
│ Seeds  Leech.  Peers  Downl.   │
│ tracker message, if any        │
└────────────────────────────────┘
```

Values: `num_seeds`, `num_leeches`, `num_peers`, `num_downloaded`; negative or missing values show `-`.

Peer card:

```
┌────────────────────────────────┐
│ 39.40.28.47:52471   libtorrent │  address, client right-aligned
│ ────────────────────────────── │
│  96%    0 B/s  2.63KB/s   BT   │  icon above each value
│ Prog.   Down    Up     Conn.   │
│ [flags: D P]                   │  only when flags present
└────────────────────────────────┘
```

Values: progress, `dl_speed`, `up_speed`, connection type, `flags`. Country: show `country_code` as a small text
badge when present (emoji flags do not render on Windows); builder may drop it if it crowds the header.

### 5. Phone main header context

- The header shows the active server's name with the free disk space under it (`free_space_on_disk` from
  `ServerStateStoreService`), in the existing header's space. The search stays available (builder's call whether it
  stays inline or becomes a search icon that expands, like qBitController; the inline field must not become
  unusable).
- A thin line above the card list shows global download and upload speed (and session totals if they fit), from
  the same server state.

### 6. Drawer server switcher

- The drawer lists the configured servers at the top, the active one highlighted. Tapping another emits
  `{ type: 'UI_SERVER_SWITCH', id }`, the same command the menu bar uses, and closes the drawer.
- The status filters (`app-status`) stay below.

## Testing

- Unit tests next to each changed component/service, as the branch does today: layout decision per platform and
  width, deferred phone branch, modal `fullscreen` option per platform, header/footer phone variants, actions sheet
  content matches the dropdown actions, tracker/peer card values and `-` fallbacks, server switch emit.
- Manual: `npm run start:phone` and `start:tablet` (both show the phone UI), and a desktop window at 768px and full
  width, for every General tab card.

## Builder's calls

- Container query breakpoints and exact spacing.
- Whether the Trackers/Peers phone lists also go behind `@defer`.
- Search field vs expandable search icon in the phone header.
- Icon choices for the card stats (Font Awesome, as elsewhere).
- How the shared action list for the footer dropdowns and the Actions sheet is structured.

## Follow-ups on #397 (not in this spec)

- Content tab file tree on phone.
- Android back button closing the modal (with the Capacitor shell).
