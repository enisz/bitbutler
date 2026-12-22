# Mobile-first redesign, part 2: Main view - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One torrent list page for every form factor: sidebar/drawer, Grid or Cards view on a shared list layer, mouse and touch interaction models, a phone status bar with a Transfer sheet, and a server picker modal.

**Architecture:** `pages/main` stays the single shell. The Cards view (ported from the old branch's `torrent-card-list`) and the existing AG Grid both read `FilterService`, one sort state, `SelectionStoreService` and the grid context menu builder. Phone-only presentation is chosen with `PlatformService.isPhone()`.

**Tech Stack:** Angular 22 signals, `@angular/cdk/scrolling`, AG Grid, ng-bootstrap, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`, section "2. Main view". Requires part 1 (`PlatformService`, `ModalLauncherService`, `bb-action-bar`, `app-bb-bottom-sheet`, `bbLongPress`, `bbTouchContextMenu`, `fitToViewport`).

## Global Constraints

- Every new i18n key goes into both `packages/app/public/i18n/us.json` and `hu.json`.
- `npm run lint` zero warnings; `npm test` passes at the end of every task.
- Hyphen, never em dash. Commits `#397: <description>`, no Claude attribution.
- Toasts follow CLAUDE.md (Title-Case outcome title, variable detail as message, no toast for visible results).
- No action logic duplicated: actions go through the command bus and `GridContextMenuService.buildTorrentMenu`.
- Old-branch files via `git show origin/397-responsive-mobile-ui-redesign:<path>`.
- Single spec: `cd packages/app && npx ng test --watch=false --include=<path>`.

## Review Focus

- 12,000 torrents in the store: switching to Cards, sorting by Name and scrolling stays smooth (filter plus sort under about 10 ms; measure once with a generated store in a spec or the console).
- A torrent removed on the server while selected disappears from the selection and the action bar count drops.
- Grid sorted by a column that has no card key (for example Tracker): switching to Cards keeps the previous card sort, no error.
- Shift+click across a filtered Cards list selects only the visible range between the two cards.
- Server picker with 20 servers: the list scrolls inside the modal; clicking the active server just closes it.

---

### Task 1: List view setting and shared sort state

**Files:**

- Modify: `packages/app/src/app/models/torrent-list-grid.model.ts`, `services/torrent-list-grid.settings.service.ts` (+ spec)
- Create: `packages/app/src/app/services/torrent-list-state.service.ts`, `torrent-list-state.service.spec.ts`
- Modify: `pages/main/grid/grid.ts` (+ spec), `pages/main/grid/grid.lib.ts` (sort sync)

**Interfaces:**

- Produces in `torrent-list-grid.model.ts`:
  - `export type TorrentListView = 'grid' | 'cards'`
  - `export const CARD_SORT_KEYS = ['added_on', 'name', 'size', 'progress', 'dlspeed', 'upspeed', 'ratio', 'last_activity'] as const; export type CardSortKey = (typeof CARD_SORT_KEYS)[number]`
  - new fields on `TorrentListGridSettings`: `view: TorrentListView` (default `'grid'`), `listSort: { key: CardSortKey; desc: boolean }` (default `{ key: 'added_on', desc: true }`)
- Produces `TorrentListStateService` (`providedIn: 'root'`):
  - `readonly view: Signal<TorrentListView>` - always `'cards'` when `PlatformService.isPhone()`, else the setting
  - `readonly sort: Signal<{ key: CardSortKey; desc: boolean }>`
  - `readonly compact: Signal<boolean>` (the existing `compactRows`)
  - `readonly items: Signal<Torrent[]>` - `FilterService.filtered()` sorted by `sort()`, ties broken by hash (port the comparator from the old branch's `phone-list-state.service.ts`)
  - `setSort(key: CardSortKey): Promise<void>` - same key flips direction; a new key starts descending except `name` ascending
  - `setView(view: TorrentListView): Promise<void>`
  - `syncFromGrid(colId: string, sort: 'asc' | 'desc' | null): void` - updates `listSort` only when `colId` is a `CardSortKey` and `sort` is not null

- [ ] **Step 1: Write failing tests** for `TorrentListStateService`: `defaults to grid view and added_on desc`, `phone forces cards`, `sorts by name ascending with hash tie-break`, `numeric keys sort with missing values as 0`, `setSort on the same key flips direction`, `syncFromGrid ignores non card columns`, `syncFromGrid adopts a card column`, `sorts 12000 torrents in under 50 ms` (generated fixtures; a coarse guard, not a benchmark).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (settings read/write through `TorrentListGridSettingsService` with the old branch's enqueue pattern so read-modify-write calls do not race). **Step 4: Run** → PASS.
- [ ] **Step 5: Grid sync.** In the grid's `onSortChanged` call `syncFromGrid` with the primary sorted column; when `listSort` changes while the grid is not the source (Cards changed it), apply it with `api.applyColumnState({ state: [{ colId: key, sort }], defaultState: { sort: null } })`. Grid spec: `sorting the grid by size updates the list sort`, `a list sort change sorts the grid column`.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: add list view setting and shared sort state`.

### Task 2: Cards view with mouse and touch models

**Files:**

- Create (port then adapt): `packages/app/src/app/pages/main/cards/torrent-card-list/torrent-card-list.ts`, `.html`, `.scss`, `.spec.ts` (from old `pages/main/phone/torrent-card-list/*`)
- Create: `pages/main/cards/card-more.utils.ts` (+ spec) (from old `pages/main/phone/phone-more.utils.ts`)

**Interfaces:**

- Consumes: `TorrentListStateService.items/compact`, `SelectionStoreService.selected` (`signal<Torrent[]>`), `GridContextMenuService.buildTorrentMenu(data)`, `PlatformService.isTouch`, `bbLongPress`.
- Produces: `app-torrent-card-list` with outputs none; state lives in services. Public signal `readonly selectionMode: Signal<boolean>` (touch only) and methods `selectAll(): void`, `clearSelection(): void` used by the shell.
- Produces: `buildMoreEntries(entries: ContextMenuEntry[]): ContextMenuEntry[]` (grid-only entries dropped, `files.setSavePath` first).

Behaviour (spec 2.3): mouse - click selects one, Ctrl toggles, Shift selects the range in `items()` order, double click runs `rowDoubleClickAction` (`DETAILS` → `UI_OPEN_TORRENT_DETAILS`, `SAVE_PATH` → `UI_OPEN_DESTINATION`, `INLINE_EDIT` → `UI_RENAME_TORRENT`, `NONE` → nothing), right click opens the context menu at the pointer, hover shows a "..." button that opens the same menu. Touch - tap opens details, long press enters selection mode with that card selected, taps then toggle, leaving selection mode clears it. Item size 96px, compact 44px. Removed torrents are pruned from the selection (port the prune effect). No checkboxes.

- [ ] **Step 1: Port** the component and its spec; rename the selector/class to `TorrentCardList`; replace `PhoneListStateService` with `TorrentListStateService` and the old selection with `SelectionStoreService`.
- [ ] **Step 2: Write failing tests** for the new mouse model: `click selects a single card`, `ctrl click toggles`, `shift click selects the visible range`, `double click with DETAILS opens details`, `double click with INLINE_EDIT opens rename`, `right click opens the context menu with the selection`, `hover button opens the context menu`; keep/adapt the ported touch tests: `tap opens details`, `long press enters selection mode`, `tap toggles in selection mode`, `removed torrents leave the selection`.
- [ ] **Step 3: Run** → FAIL on the new tests. **Step 4: Implement.** **Step 5: Run** → PASS.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: add cards view with mouse and touch selection`.

### Task 3: One shell: sidebar/drawer, phone top bar, view switch, selection bar

**Files:**

- Modify: `packages/app/src/app/pages/main/main.ts`, `main.html`, `main.scss`, `main.spec.ts`
- Create: `pages/main/phone-top-bar/phone-top-bar.ts`, `.html`, `.scss`, `.spec.ts`; `pages/main/selection-header/selection-header.*`
- Reference: old `pages/main/phone/phone-main/*` (markup and styles for the top bar, drawer, selection header, sort sheet)

**Interfaces:**

- Consumes: `TorrentListStateService.view`, `PlatformService.isPhone/isTouch`, `TorrentCardList.selectionMode/selectAll/clearSelection`, `bb-action-bar`, `ServerStateStoreService` (free space).
- Produces: `Main.drawerOpen: WritableSignal<boolean>`; sidebar header server name button emits `openServerPicker()` (wired in Task 5).

Layout (spec 2.1): the `aside` is docked when the page is wider than 1000px (builder may tune) and `!isPhone()`; otherwise it is an off-canvas drawer opened by a hamburger, with a close X in its header, closed by backdrop click or Escape. The sidebar header shows the server name with a caret as a button. Top area: `app-button-bar` unless `isPhone()`, then `app-phone-top-bar` (hamburger, server name, free space under it, settings gear emitting `UI_OPEN_SETTINGS`, search field bound to `FilterService.setSearch`). List area: `@if (view() === 'grid') <app-grid>` else `<app-torrent-card-list>`. Phone: a floating "+" (`UI_ADD_TORRENT`) bottom right; in touch selection mode `app-selection-header` (N selected, Select all, close X) replaces the top bar and a `bb-action-bar` with Start (`TORRENT_RESUME`), Stop (`TORRENT_PAUSE`), Delete (`UI_TORRENT_DELETE_REQUEST`), More (entries from `buildMoreEntries`) replaces the status bar. Card sort control: tablet/desktop - a sort dropdown above the cards; phone - a sort icon in the top bar opening the sort bottom sheet (port from old `phone-main`), active key with a direction caret.

- [ ] **Step 1: Write failing tests** in `main.spec.ts`: `renders the grid for grid view`, `renders cards for cards view`, `phone renders the phone top bar instead of the button bar`, `phone shows the add button`, `drawer opens from the hamburger and closes on backdrop`, `selection mode swaps in the selection header and action bar`, `action bar Start emits TORRENT_RESUME`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check:** `start:desktop` unchanged at full width; narrow window shows the drawer; `start:phone` shows top bar, cards, "+"; long press shows the selection bar.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: one main shell with drawer, phone top bar and view switch`.

### Task 4: Phone status bar and Transfer sheet

**Files:**

- Create: `pages/main/phone-status-bar/phone-status-bar.*`, `pages/main/transfer-sheet/transfer-sheet.*` (with specs)
- Modify: `pages/main/main.html` (phone footer), i18n files

**Interfaces:**

- Consumes: `ServerStateStoreService` (speeds, limits, free space, connection, DHT nodes, alt speed state - read `pages/main/server-state/server-state.ts` for the field names it uses), `CommandBusService`, `app-bb-bottom-sheet`.
- Commands: limits use the same command the status bar widgets emit (read `server-state.ts` for the exact `UI_LIMIT_TRANSFER` payload), turtle `TRANSFER_LIMIT_ALTERNATIVE_TOGGLE`, `TORRENT_RESUME_ALL`, `TORRENT_PAUSE_ALL`.

- [ ] **Step 1: Write failing tests:** phone status bar `shows download, upload and free space`, `tap opens the transfer sheet`; transfer sheet `shows connection and DHT nodes`, `download limit row emits the download limit command`, `upload limit row emits the upload limit command`, `turtle switch emits TRANSFER_LIMIT_ALTERNATIVE_TOGGLE`, `Start all emits TORRENT_RESUME_ALL`, `Stop all emits TORRENT_PAUSE_ALL`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; on phone the footer shows `app-phone-status-bar` (hidden in selection mode), elsewhere `app-server-state` unchanged. **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: phone status bar with transfer sheet`.

### Task 5: Server picker and the native Servers submenu

**Files:**

- Create: `packages/app/src/app/modals/server-picker/server-picker.ts`, `.html`, `.scss`, `.spec.ts`
- Modify: `pages/main/main.ts` (open the picker), `packages/electron/src/menu.ts` and `menu.spec.ts` (remove the Servers submenu), `services/menu-bar-command-handler.service.ts` (+ spec; drop `server.select` handling), i18n files

**Interfaces:**

- Consumes: `ServerStoreService` (server list, `currentServerId`), `ModalLauncherService.open(ServerPicker, { kind: 'form' })`, `app-bb-radio-group` with `app-bb-radio` (label = name or host, sub = `protocol://host:port`).
- Produces: picker emits `UI_SERVER_SWITCH { id }` and closes on selection; selecting the active server only closes; a **Manage servers** button emits `UI_MANAGE_SERVERS` and closes (part 5 turns that into navigation).

- [ ] **Step 1: Write failing tests:** `lists every server with its URL`, `marks the active server`, `choosing another server emits UI_SERVER_SWITCH and closes`, `choosing the active server only closes`, `Manage servers emits UI_MANAGE_SERVERS`; electron `menu has no Servers submenu`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** app and electron specs → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: server picker modal, drop the native Servers submenu`.

### Task 6: Touch support for grid and status bar settings

**Files:**

- Modify: `pages/main/grid/grid.html`/`grid.ts` (+ spec) - `bbTouchContextMenu` on the grid host when `isTouch()`
- Modify: `pages/settings/status-bar/status-bar.html`/`.ts` (+ spec) - `cdkDragStartDelay` 300 ms when `isTouch()`, up/down buttons per item

- [ ] **Step 1: Write failing tests:** grid `long press on a row opens the context menu on touch`; status bar settings `up moves an item up`, `down moves an item down`, `drag start delay is 300 on touch and 0 otherwise`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: touch context menu on the grid and touch-friendly status bar ordering`.

### Task 7: Grid/Cards choice in settings

**Files:**

- Modify: `pages/settings/torrent-list-grid/torrent-list-grid.html`, `.ts`, spec; i18n files

- [ ] **Step 1: Write failing test:** `shows the Grid/Cards choice and saves it`, `hides the choice on phone`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** an `app-bb-radio-group appearance="cards"` with Grid and Cards at the top of the pane, wired through the pane's existing save flow (part 5 replaces that flow with instant save). **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check:** choose Cards on desktop, the list switches after saving; phone has no such option.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: choose grid or cards in settings`.
