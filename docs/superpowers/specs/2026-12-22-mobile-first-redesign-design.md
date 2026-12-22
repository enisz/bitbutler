# Mobile-first redesign - design

Issue: #397. Branch: `397-mobile-first-redesign`, created from `main`. Delivered as one PR.

The earlier attempt lives on branch `origin/397-responsive-mobile-ui-redesign` ("the old branch"). It is a
**source of parts only**. Nothing is merged from it; pieces listed in "Porting from the old branch" are copied
with `git show origin/397-responsive-mobile-ui-redesign:<path>` and adapted to this design.

## Intent and why

BitButler is an Electron desktop app for remote qBittorrent-nox servers (Angular 22 zoneless renderer). The
owner wants Android and iOS versions later (Capacitor shell, a separate future project) and has already built a
phone UI once, on the old branch. That attempt grew from ad-hoc decisions made along the way and left a
duplicated UI: a separate phone shell, a separate mobile settings route, and `isPhone()` branches scattered
through shared components. The owner also wants to change the desktop UI substantially.

This redesign starts again from `main` with a **mobile-first** approach: one UI model that serves phone, tablet
and desktop, adapting rather than being swapped out. Desktop changes are intended and welcome, as long as the
desktop keeps its power features (AG Grid torrent list, column filters, sorting, customisable status bar).

The owner has about **12,000 torrents**. Performance with that many is a hard requirement for every list.

## Goals

1. One shell, one settings page, one implementation per list, used on every form factor.
2. Phone UI that covers the everyday tasks: list, search, add, delete, relocate, tags, details, settings.
3. A desktop UI that is calmer and more consistent: fewer footer buttons, instant-save settings, one merged
   settings page, a server picker in the sidebar.
4. No floating element (dropdown, popover, menu, sheet) ever extends past the viewport; long ones scroll.
5. Every phone-only or platform-only decision is made in one place (`PlatformService`), never ad hoc.

## Non-goals

- The Capacitor shell, moving the qBittorrent client and poller out of the Electron main process, native
  file/share handling, the Android back button. Separate later project.
- Redesigning the login page beyond the dropdown fix and the shared quick-settings dropdown.
- New features unrelated to layout (RSS, search plugins, logs viewer, bottom tab navigation).

## Anti-goals (a failure even if it technically works)

- Two implementations of the same screen or list, chosen by form factor.
- A desktop install that shows the phone layout because the window is narrow.
- Losing a desktop capability (grid sort/filter, column config, status bar widgets, inline edit in the grid).
- Hidden information: horizontal scrolling of content, text cut off with no way to read it on phone.
- A second interaction model for the same thing (for example a different way to edit files on phone).

## Constraints

- Angular 22, zoneless, signals (`signal`, `computed`, `effect`), standalone components, ng-bootstrap,
  Bootstrap 5, AG Grid, `@angular/cdk` (virtual scroll, drag-drop, already used).
- Renderer talks to Electron only through `window.bitbutler.*`; user actions go through the command bus.
- CLAUDE.md rules: toasts, i18n in `packages/app/public/i18n/us.json` and `hu.json` (every new key in both),
  zero lint warnings, hyphen instead of em dash, commit format `#397: ...`, no Claude attribution.
- Spec and plan files stay on the branch and are removed in their own commit before the PR.

## Approaches considered

**Where to start.** (a) New branch from `main`, porting chosen parts from the old branch (chosen by the owner:
clean base, only what was agreed goes in). (b) Continue the old branch and unpick its decisions (rejected: the
duplication is structural). (c) New branch with no porting (rejected: throws away good, tested parts).

**Phone vs tablet.** Viewport width alone (old branch) breaks in two cases: a large phone in landscape is wider
than 900px and would get the tablet layout, and an iPad mini in portrait (744px) would get the phone layout.
Chosen: on the mobile platform the **shortest screen side** decides (Android's `sw600dp` convention), so rotation
never flips the layout.

**Torrent list on desktop.** (a) Replace AG Grid with cards everywhere (rejected by the owner: the grid is the
soul of the desktop app). (b) Grid only on desktop, cards only on phone. (c) Chosen: a user setting
**Grid / Cards** on tablet and desktop, cards always on phone. Both views sit on one shared layer.

**Details modal actions.** (a) One "Actions" dropdown button. (b) Icons in the header with a "..." overflow
(rejected by the owner: a small unlabeled icon is easy to miss). (c) Chosen: an **action bar** of icon-over-label
buttons, the same component as the phone selection bar.

**Server switching.** (a) Server list inside the drawer (old branch; rejected: does not scale). (b) Dropdown under
the server name. (c) Chosen: a **server picker modal** opened from the server name in the sidebar header, the
native Servers submenu removed.

**Phone status/transfer controls.** (a) Move turtle mode and global limits into settings (rejected: they are
quick toggles, not preferences). (b) Chosen: the phone status bar is tappable and opens a **Transfer sheet**.

**Manager screens (servers, tags, categories).** (a) Follow the Grid/Cards setting (two implementations each).
(b) Chosen: **lists everywhere**, AG Grid removed from them. They have few columns and little need for column
sorting/filtering.

**Torrent already exists.** (a) Keep the modal. (b) Chosen: delete the modal, show a toast with an "Open
details" action on every path.

## Core concepts

`PlatformService` (port and extend from the old branch) is the single source of truth for three independent
values. Components read signals from it; nothing else decides "mobile".

| Value        | Values                           | Source                                                                                                                                                                                |
| ------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform`   | `desktop` \| `mobile`            | build-time `environment.appPlatform`, overridden in dev by `window.bitbutler.appPlatform` (Electron `BB_WINDOW_MODE`)                                                                 |
| `formFactor` | `phone` \| `tablet` \| `desktop` | `desktop` platform: always `desktop`. `mobile` platform: `phone` when the shortest viewport side is below 600px (`(max-width: 599.98px), (max-height: 599.98px)`), otherwise `tablet` |
| `isTouch`    | boolean                          | `(pointer: coarse)` media query, live                                                                                                                                                 |

Capabilities are derived flags on the same service, so panes and menu entries declare what they need instead of
checking the platform:

| Capability        | desktop | mobile          | Used by                                                                                          |
| ----------------- | ------- | --------------- | ------------------------------------------------------------------------------------------------ |
| `nativeMenu`      | yes     | no              | settings shows session/data/help entries anyway; native menu only on desktop                     |
| `startup`         | yes     | no              | Startup pane                                                                                     |
| `localFileSystem` | yes     | no              | Path mappings pane, "Show in folder" actions                                                     |
| `autoUpdate`      | yes     | no              | update-available modal, Check for updates                                                        |
| `torrentArchive`  | yes     | no              | Import / Export torrents                                                                         |
| `quit`            | yes     | yes, except iOS | Quit entry. There is no OS signal yet; default `true` and leave a TODO for the Capacitor project |
| `logsFolder`      | yes     | no              | Open logs folder                                                                                 |

Width-dependent sub-layouts inside a component (two-line file tree rows, segmented radios, General tab grids,
flat sections) use **container width**, not `formFactor`, so a narrow desktop window or a narrow modal gets the
same result as a phone. Add one reusable way to observe a host element's width as a signal (for example an
`observeWidth(elementRef)` helper built on `ResizeObserver`); CSS container queries are fine where only styling
changes.

`formFactor === 'phone'` is used only where the phone gets a different presentation (card list forced, top bar,
drawer always, compact status bar, full-screen modals, action bar with More). Tablet uses the desktop
presentation with touch support.

**Dev modes** (port `scripts/start-mode.cjs` and the npm scripts from the old branch): `npm run start:phone`
(mobile platform, window about 412x915), `npm run start:tablet` (mobile platform, about 1180x820, resizable to
portrait), `npm run start:desktop`. `BB_WINDOW_MODE` is ignored in packaged builds.

## 1. Foundations

These are shared pieces every later section relies on. Build them first.

### 1.1 Modal kinds and full-screen layout

Replace the per-call `size`/`fullscreen` options in `ui-command-handler.service.ts` (and other `modalService.open`
calls) with one helper that takes a **kind**:

| Kind      | Modals                                                                                                                                                                                                                                         | Desktop/tablet                            | Phone           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | --------------- |
| `confirm` | confirm, delete-torrent                                                                                                                                                                                                                        | small, centered                           | small, centered |
| `form`    | rename-torrent, set-path, set-torrent-tags, set-torrent-category, tag-editor, category-editor, transfer-limit, share-limit, credential-prompt, server-editor, export-configuration, import-configuration, server picker, manager modal wrapper | `lg` (keep today's size where it differs) | full screen     |
| `page`    | torrent-details, add-torrent, import-torrents, export-torrents, update-available                                                                                                                                                               | `xl`                                      | full screen     |

The helper may accept a desktop size override. Phone full screen is decided by `formFactor`, nothing else.

Full-screen layout (global styles, applies to every full-screen modal): `.modal-content` is a flex column with
full height, the header is one line (title and close X, title truncated), `.modal-body` takes the remaining
space (`flex: 1`) and scrolls, the footer always sits at the bottom and adds `env(safe-area-inset-bottom)`
padding. This fixes the bug where the footer floats up when content is short (seen in details Peers/Content and
add-torrent Files).

### 1.2 Floating elements never overflow

- `ngbDropdown` menus (`.bb-toolbar-dropdown`, login quick settings, details menus, button-bar menus): their
  height is limited to the space available on the side they open and they scroll (`overflow-y: auto`). A fixed
  `max-height` in `calc(100dvh - ...)` is the minimum; a Popper modifier that sizes to the available space is
  preferred (builder's call).
- `bb-popover`: auto placement with fallbacks (top, bottom, then sides), `max-width: calc(100vw - 16px)`, never
  positioned off-screen. Applies to all popovers.
- ng-select dropdowns: same height rule.
- The torrent context menu already limits its height; keep it.

### 1.3 Dialog buttons in narrow space

The unified button system from #393 stays for dialog decisions (Add, Save, Cancel, Close, confirm Delete). In a
narrow footer the buttons are equal width side by side and the icon segment stays inside the button (today on
phone the Add button stretches with its icon next to the text and Cancel's X detaches to the far right).

### 1.4 Radio groups in narrow space

`app-bb-radio-group` (`components/form-controls/bb-radio-group`) keeps its card look when the group is wide.
When its container is narrow (threshold builder's call, around 480px):

- **3 options or fewer**: a segmented control; the selected option's description shows below it.
- **4 or more options**: a compact list: radio rows without card frame or padding, description only under the
  selected row.
- An input (for example `narrow="auto" | "segmented" | "list"`, default `auto`) overrides the choice.

Every existing usage gets this automatically (about 27 groups in 12 files: add-torrent, transfer-limit,
share-limit, import/export modals, qB settings storage and seeding ratios, app settings general, appearance,
notifications, torrent list). Desktop at normal widths looks as today.

### 1.5 Forms in narrow space

- `bb-section-card` becomes a flat section when narrow: the title stays, frame and inner padding go.
- Help "?" popovers sit **next to the label** everywhere (as the Options tab switches already do), never in a
  separate column to the right of the field. Applies on desktop too.
- Read-only values shown as input fields become plain text (add-torrent Size and Free space become one line:
  `3.8 GB · 630.27 GB free`).

### 1.6 Action bar, bottom sheet, long press

- **`bb-action-bar`** (new, generalised from the old branch's `phone-action-bar`): a row of icon-over-label
  buttons. Each action has id, icon, label key, disabled, optional `danger`, and either a `run` callback or a
  grouped submenu. When there are more actions than fit (`maxVisible`, default 4 on phone, unlimited otherwise)
  the rest go behind a **More** button: a bottom sheet on phone, a dropup on tablet/desktop. Submenus open the
  same way. A content projection slot at the end lets a modal wrapper add its Close button.
- **`bb-bottom-sheet`**: port from the old branch as is (generic), scrollable, never taller than the viewport.
- **`bbLongPress`** directive: port (500 ms, 10 px move tolerance, swallows the following click).
- **`touch-context-menu`** directive: port; opens the grid context menu on long press (tablet grid).

### 1.7 No autofocus on touch

The `autofocus` directive does nothing when `isTouch` is true, so the keyboard does not pop up over half the
screen when a modal opens.

### 1.8 Login page

- The quick settings dropdowns (language, theme family, mode) get the overflow rule from 1.2.
- The three near-identical dropdowns in `login.html` become one shared component (my call; reduces duplication).
- The Host field stays an ng-select (searchable, already scrolls).

## 2. Main view (torrent list page)

### 2.1 One shell

`pages/main` keeps one layout on every form factor:

- **Sidebar** (status, trackers, categories, tags filters; `pages/main/status`) is docked on wide screens and a
  drawer opened by a hamburger button on narrow screens. Phone: always the drawer, with a close X in its header.
  The width at which desktop/tablet switches to the drawer is the builder's call.
- **Sidebar header**: logo, "BitButler", and the active server name with a caret (`localhost ▾`). Clicking the
  name opens the server picker (2.5). The server list that the old branch put inside the drawer is not ported.
- **Top area**: tablet/desktop keep today's toolbar (`pages/main/button-bar`) unchanged. Phone shows a top bar:
  hamburger, server name with free disk space under it, settings gear; the search field below it (as on the old
  branch's phone header). The phone has no sort or density buttons in the header.
- **List area**: Grid or Cards (2.2).
- **Bottom**: the status bar (2.4). On phone the add button "+" floats bottom right above it.

The old branch's `phone-main` is a source of markup and styles for the phone top bar, drawer and selection
header, not a component to port as a separate shell.

### 2.2 Grid or Cards

- New setting `torrentListView: 'grid' | 'cards'` (default `grid`), in the "Torrent list" settings pane (5.3).
  Not shown on phone; phone always uses cards.
- **Grid**: the existing AG Grid (`pages/main/grid`), unchanged, including inline edit and column filters.
  Tablet adds long press for the context menu (`touch-context-menu`).
- **Cards**: port `torrent-card-list` from the old branch (cdk virtual scroll, card 96px, dense row 44px). The
  card content is the same on every form factor: name, state and percentage, progress bar, size, speeds,
  ETA/ratio. Density follows the existing `compactRows` setting (one setting for both views).
- **Shared layer** under both views:
  - filtering: `FilterService.filtered()` (sidebar filters and search);
  - sorting: one sort state (key, direction) shared by both views. Card sort keys: Added on (default, newest
    first), Name, Size, Progress, Download speed, Upload speed, Ratio, Last activity. When the grid sorts by a
    column that is also a card key, the cards use it and vice versa; otherwise each view keeps its own last key.
    Port the sorting/tie-break logic from the old branch's `phone-list-state.service.ts` (12k torrents measured
    at about 5 ms);
  - selection: `SelectionStoreService`, so the toolbar, context menu and status bar act on the same selection;
  - actions: the context menu entries from the grid's context menu builder (`buildTorrentMenu` in
    `pages/main/grid/context-menu`) and the command bus. No action logic is duplicated.
- Card sort control: on phone a sort entry in the selection-free top area or the sort bottom sheet from the old
  branch (builder's call on placement, it must not crowd the top bar); on tablet/desktop a sort dropdown above
  the cards.

### 2.3 Interaction models

|                          | Mouse (`isTouch` false)                                      | Touch (`isTouch` true)                  |
| ------------------------ | ------------------------------------------------------------ | --------------------------------------- |
| Click/tap                | selects                                                      | opens details                           |
| Ctrl/Shift + click       | toggle / range select                                        | -                                       |
| Double click             | `rowDoubleClickAction` setting                               | -                                       |
| Right click / long press | context menu                                                 | enters selection mode, selects the card |
| Hover                    | shows a "..." button on the card that opens the context menu | -                                       |

- `rowDoubleClickAction` values stay (`SAVE_PATH` = show in folder/open destination, `DETAILS`, `NONE`,
  `INLINE_EDIT`). In the card view `INLINE_EDIT` opens the rename modal (`UI_RENAME_TORRENT`).
- No checkboxes on cards.
- Touch selection mode: the header shows "N selected", Select all, close X. The bottom shows the action bar:
  **Start, Stop, Delete, More**. More opens a bottom sheet with the remaining context menu entries (port
  `phone-more.utils.ts`: grid-only entries dropped, set save path first). Delete always confirms.
- Removed torrents are pruned from the selection (port the prune effect).

### 2.4 Status bar

- Tablet/desktop: the existing customisable status bar, unchanged. Its settings pane's drag-drop reorder gets
  `cdkDragStartDelay` on touch and up/down buttons as a non-drag alternative (as the grid column order has).
- Phone: a compact bar at the **bottom** (download speed, upload speed, free space). The old branch had this line
  at the top; it moves to the bottom to match desktop. In touch selection mode the action bar replaces it.
- Tapping the phone bar opens the **Transfer sheet** (bottom sheet):
  - connection state and DHT nodes;
  - download speed with its global limit, upload speed with its global limit; tapping a limit opens the existing
    limit modal via the same command the status bar widget uses (`TransferLimitCommandHandlerService`);
  - alternative speed limits (turtle) switch: `TRANSFER_LIMIT_ALTERNATIVE_TOGGLE`;
  - free space;
  - **Start all** and **Stop all**: `TORRENT_RESUME_ALL` / `TORRENT_PAUSE_ALL`, the same commands as the desktop
    toolbar buttons.
- Data comes from `ServerStateStoreService`, the same source as the status bar.

### 2.5 Server picker

- New `form` modal listing configured servers with `app-bb-radio-group`: name as label, host URL as
  description, active server selected. Body scrolls.
- Clicking a server switches immediately (`UI_SERVER_SWITCH`) and closes the modal. No Connect button. Failure
  uses today's error handling.
- Below the list: a **Manage servers** button that navigates to the Servers settings pane (5.4).
- Electron `menu.ts`: remove the Servers submenu (`server.select`). The tray has no server list.

## 3. Torrent details

### 3.1 Layout

- Phone: full screen (`page` kind). Header: torrent name and close X only (state dot, hash chip and size/added
  line hidden; they are on the General tab). Tabs on one line, horizontally scrollable, hidden scrollbar, active
  tab scrolled into view. Port these from the old branch's `torrent-details.*`.
- Tablet/desktop: modal as today.

### 3.2 Footer action bar

Replace the five split dropdown buttons (Control, Files, Manage, Limits, Maintenance) and Delete with
`bb-action-bar`. One action list feeds every presentation: port `torrent-details-footer.model.ts`
(`buildDetailsFooterGroups`) from the old branch.

```
desktop/tablet
 ▶         📁      🏷       ⇅        🔧         🗑               [Close ✕]
Control   Files  Manage  Limits  Maintenance  Delete
 (each group opens a dropup; Delete opens the delete confirmation)

phone (same as the list selection bar)
 ▶      ⏸      🗑      ⋯
Start  Stop  Delete  More   (More: bottom sheet with every group as a section)
```

The Close button stays bottom right on tablet/desktop; on phone the header X closes. The dirty-state guard
(`beforeDismiss` / `canDeactivate`) keeps working for both.

### 3.3 General tab

Width-driven (container queries), all form factors; port from the old branch's `general.scss`/`general.html`:

- hero KPI tiles: 4 columns wide, 2x2 narrower, 1 column very narrow; all tiles always fully visible;
- tile secondary lines wrap;
- key-value rows: label above value when narrow; long values (paths) wrap sensibly;
- cell grids: 3, 2 or 1 columns; numbers and dates never split mid-value;
- no horizontal scrollbar at any width.

### 3.4 Trackers and Peers

- Phone: lists/cards (port `trackers-list` and `peers-list` from the old branch).
- Tablet/desktop: follow `torrentListView`: `grid` shows today's AG Grid, `cards` shows the lists.

### 3.5 Content tab and `bb-file-tree`

The file tree (`components/bb-file-tree`) is shared with add-torrent. When its container is narrow (threshold
builder's call, around 560px):

- rows become two lines: line 1 caret, (checkbox in edit mode), icon, name across the full width (input in edit
  mode); line 2 size, thin progress bar, priority pill (priority select in edit mode, "Skipped" label for
  priority 0);
- indent per depth level drops to about 12px;
- the virtual scroll item size follows the layout (36px wide, about 56px narrow; edit mode may need more);
- the header wraps to two lines: stats and size, then the expand/collapse/edit buttons and the filter.

Edit mode keeps working the same way on phone. No separate bottom-sheet editing model.

## 4. Add torrent and the other modals

### 4.1 Add torrent

- Keeps its four tabs (General, Options, Limits, Files) on every form factor. Phone: full screen, tabs on one
  scrollable line, footer pinned (1.1).
- Gets 1.2-1.5 automatically: popovers stay on screen, Add/Cancel fit, segmented radios (input mode, layout,
  limits), flat sections, "?" next to labels, Size/Free space as one line.
- Files tab uses the two-line file tree (3.5).
- Footer buttons stay dialog buttons (Add, Cancel).

### 4.2 Torrent already exists

- Delete the `torrent-exists` modal and the `UI_TORRENT_EXISTS` command.
- Every path that detects a duplicate (`app.ts` open-file routing, `torrent-add-queue.service.ts`) shows the same
  toast: title "Torrent Already Exists" (new i18n key, both languages), message the torrent name, warning level,
  one `ToastAction` "Open Details" that emits `UI_OPEN_TORRENT_DETAILS`.
- Remove `duplicateAs` from `TorrentAddJob` (`packages/shared/src/models/torrent-add-job.model.ts`) and its uses.
- The "delete torrent files when the torrent already exists" setting keeps working unchanged.

### 4.3 Other modals

All get 1.1-1.5 and 1.7. Hidden on the mobile platform via capabilities: update-available (`autoUpdate`),
import/export torrents (`torrentArchive`).

## 5. Settings

### 5.1 One page, master-detail

- One route `pages/settings/:pane`. `pages/qb-settings/:pane` redirects to the matching pane. The old branch's
  separate mobile settings route is not ported.
- Wide (tablet landscape, desktop): two columns, menu left, pane right (as today's `SettingsShell`).
- Narrow: the menu is the page; opening a pane shows it full screen with a back button; back returns to the
  menu. Every pane stays mounted and `:pane` selects the visible one (today's behaviour).
- The same entries on every platform, except those whose capability is missing (see Core concepts).

### 5.2 Instant save

- Every change saves immediately; no Save, no Discard, no dirty tracking, no unsaved-changes guard on settings.
  Remove the dirty map, `pane-state.service`, `section-changed` and the related `canDeactivate` logic where they
  only serve settings.
- Switches, radios, selects, chips and drag-drop reorders save on change. Text and number fields save on blur or
  Enter, not per keystroke.
- Invalid values are not sent; the field shows its validation error.
- qBittorrent settings send only the changed preference. On failure the control reverts to the last known server
  value and an error toast appears (title for example "Failed to Save Setting", message the raw error).
- No success toast.
- **Restore defaults** moves to the bottom of each pane that has defaults (`hasDefaults`), as a plain button,
  and asks for confirmation (nothing can undo it now).

### 5.3 Pane header and layout

- Pinned header: back button and title only, one line, on every form factor.
- The pane description moves to the top of the content and scrolls away.
- Under the description one line says where the pane's values live: "Stored on this device" or "Stored on
  <server name>" (replaces today's "Changes apply to this device only" footer note).
- The page footer (logo, "BitButler", version, Save, Close) is removed. Logo and version move to About.
- The "Torrent List Grid" pane becomes **Torrent list**: Grid/Cards choice (hidden on phone), compact rows,
  double-click behaviour, card sort default; grid-only options (columns, pagination, animate rows, pause on
  modal where grid-specific) show only when Grid is chosen and never on phone (builder to sort which options are
  grid-only).

### 5.4 Merged menu

App settings, qBittorrent preferences, the managers and the former native-menu actions in one menu. Grouping is
my call:

| Group                    | Entries                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Application              | General, Appearance, Startup (`startup`), Notifications, Torrent list, Status bar (not on phone)                                    |
| Servers                  | Servers (manager, 5.5)                                                                                                              |
| Current server: `<name>` | Polling, Path mappings (`localFileSystem`), Bandwidth, Storage, Queue limits, Seeding ratios, Tags (manager), Categories (manager)  |
| Data                     | Import torrents, Export torrents (`torrentArchive`), Import configuration, Export configuration                                     |
| Help                     | About (pane with logo, version, links; reuse `components/about`), Check for updates (`autoUpdate`), Open logs folder (`logsFolder`) |
| Session                  | Disconnect, Quit (`quit`), visually separated, Quit in danger colour                                                                |

Data, Help (except About) and Session entries are actions: they emit the existing commands
(`UI_IMPORT_TORRENTS`, `UI_EXPORT_CONFIGURATION`, `UI_DISCONNECT`, `UI_QUIT`, ...) instead of opening a pane.

Settings are reachable only when logged in. Configuration import must silently skip settings whose capability
is missing on the importing platform.

Electron native menu (desktop): App settings and qBittorrent settings items navigate to the first pane of their
group; Manage servers/tags/categories navigate to their panes; File, Help and the rest stay. `UI_OPEN_SETTINGS`,
`UI_OPEN_QB_SETTINGS`, `UI_MANAGE_*` keep working by navigating.

### 5.5 Managers (servers, tags, categories)

- Split each of `modals/manage-servers`, `manage-tags`, `manage-categories` into:
  - a **content component** (for example `app-servers-manager`) with the list, search field, action bar and all
    logic, no `NgbActiveModal`;
  - a thin **modal wrapper** (header with title and X, body hosting the content component, Close projected into
    the action bar's end slot).
- The settings panes host the content component directly. The login page's Manage servers keeps using the modal
  wrapper. Tags and categories need a connection, so they appear only in settings.
- **Lists everywhere**, AG Grid removed from the managers, together with `manage-servers-grid.settings.service`,
  `manage-tags-grid.settings.service`, `manage-categories-grid.settings.service` and their stored state.
  - wide: one line per item (category: name, save path, usage count); narrow: two lines;
  - a search field above the list;
  - sorted by name;
  - mouse model as on cards (click selects, Ctrl/Shift multi-select, double click edits, right click menu);
  - touch: tap edits, long press selects and switches the action bar to the selection actions.
- Action bars: servers: New, Edit, Connect, Delete, Import (no selection on phone: New, Import; with
  selection: Edit, Connect, Delete). Tags: New, Delete. Categories: New, Edit, Delete. Editors (server-editor,
  tag-editor, category-editor) stay `form` modals.

## Porting from the old branch

Copy with `git show origin/397-responsive-mobile-ui-redesign:<path>`, then adapt. Paths are under
`packages/app/src/app/` unless noted. Port the matching `.spec.ts` files and adapt them too.

| Port and adapt                                                                                                                                                                                        | Notes                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `services/platform.service.ts`                                                                                                                                                                        | extend with `formFactor`, `isTouch`, capabilities; absorb `viewport.service.ts`       |
| `services/viewport.service.ts`                                                                                                                                                                        | fold into `PlatformService`; drop width-based phone detection                         |
| `environments/environment.ts`, `environment.mobile.ts`, `packages/app/angular.json` mobile configuration                                                                                              | as is                                                                                 |
| `scripts/start-mode.cjs`, root and app `package.json` scripts, `packages/electron/src/main-window.ts`, `main.ts`, `ipc/electron.ts`, `preload.ts`, `packages/shared/src/ipc.types.ts` (`appPlatform`) | dev window modes; review against current main before copying                          |
| `components/bb-bottom-sheet/*`                                                                                                                                                                        | as is                                                                                 |
| `directives/long-press.ts`, `directives/touch-context-menu.ts`                                                                                                                                        | as is                                                                                 |
| `pages/main/phone/phone-action-bar/*`                                                                                                                                                                 | generalise into `components/bb-action-bar`                                            |
| `pages/main/phone/torrent-card-list/*`                                                                                                                                                                | becomes the Cards view, used on every form factor                                     |
| `pages/main/phone/phone-list-state.service.ts`                                                                                                                                                        | becomes the shared sort/list state; no separate mobile compact setting                |
| `pages/main/phone/phone-more.utils.ts`                                                                                                                                                                | More sheet entries                                                                    |
| `pages/main/phone/phone-main/*`                                                                                                                                                                       | markup/styles source for the phone top bar, drawer, selection header, sort sheet only |
| `modals/torrent-details/torrent-details-footer.model.ts`                                                                                                                                              | the single action list                                                                |
| `modals/torrent-details/torrent-details.*`, `general/general.*`                                                                                                                                       | phone header, scrollable tabs, container-query General tab                            |
| `modals/torrent-details/peers/peers-list/*`, `trackers/trackers-list/*`                                                                                                                               | the list presentations                                                                |
| `components/bb-select-list/*`                                                                                                                                                                         | if the sort sheet or server picker needs it                                           |
| `styles.scss` phone additions (`100dvh`, safe area)                                                                                                                                                   | review and keep what still applies                                                    |

Do **not** port: `pages/settings/mobile-list/*`, `mobile-settings-page.config.ts`, the `mobile-settings` routes,
`guards/platform.guard.ts` (unless the merged settings need it), `services/mobile-list-settings.service.ts`,
`models/mobile-list-settings.model.ts`, the drawer server list, the separate phone shell switch in `main.html`,
`tree.txt`.

## Removed

- `modals/torrent-exists/*`, `UI_TORRENT_EXISTS`, `duplicateAs`.
- Settings dirty tracking, Save/Discard buttons, settings footer, unsaved-changes guard on settings.
- Native Servers submenu.
- AG Grid in the three managers and their grid settings services.
- The separate `pages/qb-settings` page (its panes move into the merged settings; the route redirects).

## Testing

- Unit tests next to every new or changed component and service, following the existing `.spec.ts` style:
  `PlatformService` (form factor from shortest side, capabilities per platform), modal kind helper, radio group
  narrow modes, action bar overflow, card list interaction per input mode, shared sort state, Transfer sheet
  commands, server picker switch, instant-save success and failure revert, managers' content components, toast
  replacing torrent-exists.
- `npm test` and `npm run lint` (zero warnings) pass after every plan task.
- Manual: `npm run start:phone`, `start:tablet` (landscape and portrait), `start:desktop` at full width and in a
  narrow window, for the main view, details (all tabs), add torrent, settings (every pane), managers, login.
- Performance: with a large torrent list (12k, or a mocked store of that size) filtering, sorting and scrolling
  the Cards view stays smooth.

## Builder's calls

- Exact width thresholds (sidebar to drawer, radio narrow, file tree two-line, General tab grids).
- How dropdown height is limited (fixed max-height or a Popper modifier).
- Placement of the card sort control.
- Which "Torrent list" options are grid-only.
- Icons for action bar entries and Transfer sheet rows (Font Awesome, as elsewhere).
- Whether phone-only components go behind `@defer`.

## Follow-ups (not in this work)

- Capacitor shell, mobile transport, secure storage, native file and magnet handling, Android back button.
- iOS detection for the `quit` capability.
- Login page redesign (for example server cards that connect on click).
