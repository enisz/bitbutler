# Mobile Torrent Details, Phone Context and Platform-Only Phone UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the phone UI mobile-platform-only and lazily loaded, turn the torrent details modal into a clean full screen view on mobile, make the General tab width-adaptive everywhere, add qBitController-style tracker/peer cards, and give the phone main screen server context and a drawer server switcher.

**Architecture:** `ViewportService.layout` decides `phone` purely from `PlatformService`; `Main` defers `PhoneMain`. The torrent details modal stays an ng-bootstrap modal; its phone variants (header, tabs, footer sheet) are gated on `ViewportService.isPhone()`. The footer actions move into one shared list consumed by both the desktop dropdowns and the phone bottom sheet. General tab layout uses CSS container queries.

**Tech Stack:** Angular 22 (zoneless, signals, `@defer`), ng-bootstrap, Bootstrap 5, SCSS container queries, Electron, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-mobile-details-and-context-design.md`

## Global Constraints

- Phone layout only on mobile platform, at every width (tablets included). Desktop is never `phone`.
- Electron desktop window: `minWidth: 768`, default unmaximized size `768x750`. Phone/tablet dev windows: no minimum.
- Mobile platform opens the details modal with `fullscreen: true`; desktop keeps `fullscreen: 'md'`.
- Desktop at normal widths must look the same as today.
- All user-visible text through `@ngx-translate`, keys added to both `public/i18n/us.json` and `hu.json`.
- `npm run lint` with zero warnings; Prettier via lint-staged.
- Commit format `#397: short description`, ending with the `Co-Authored-By` trailer.
- Hyphen `-`, never em dash, in all written text.
- Tests: app `npm test --workspace=packages/app -- --include <spec>`; electron `npm test --workspace=packages/electron -- <spec>`.

## Review Focus

1. Tracker values of `-1` (qBittorrent sends `-1` for DHT/PeX/LSD and not-contacted trackers) must show `-`, never `-1`. Test in Task 6.
2. `free_space_on_disk` is absent until the first full update: the header shows no free-space line instead of `0 B free`. Test in Task 8.
3. Tapping the already active server in the drawer only closes the drawer; it must not emit `UI_SERVER_SWITCH` (which would reconnect). Test in Task 9.
4. Opening details with `tabToOpen: 'content'` on phone: the Content tab is scrolled into view on open, not only on later clicks. Test in Task 3.
5. A very long torrent name in the phone modal header is ellipsised and the close button stays visible and clickable. Test in Task 3.

---

### Task 1: Electron desktop window minimum width

**Files:**

- Modify: `packages/electron/src/main-window.ts:82`
- Test: `packages/electron/src/main-window.spec.ts` (inside `describe('dev window mode (BB_WINDOW_MODE)')`)

**Interfaces:**

- Produces: nothing consumed by other tasks.

- [ ] **Step 1: Write the failing tests**

```ts
it('gives the desktop window a 768px minimum width and a 768x750 default size', async () => {
  const opts = await createAndGetOptions(); // the existing local helper in this describe that returns MockBrowserWindow.mock.calls[0][0]
  expect(opts).toMatchObject({ width: 768, height: 750, minWidth: 768 });
});

it('sets no minimum width on the phone and tablet dev windows', async () => {
  // set BB_WINDOW_MODE to 'phone', then 'tablet', as the neighbouring tests do
  expect(opts.minWidth).toBeUndefined();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm test --workspace=packages/electron -- main-window.spec.ts`
Expected: FAIL (`width` is 600, `minWidth` missing).

- [ ] **Step 3: Implement** - in the desktop branch of the `BrowserWindow` options use `{ width: 768, height: 750, minWidth: 768, resizable: true, fullscreenable: true, maximizable: true }`. Update the existing "defaults to the normal desktop window" assertion if it pins 600.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test --workspace=packages/electron -- main-window.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/electron/src/main-window.ts packages/electron/src/main-window.spec.ts
git commit -m "#397: desktop window minimum width"
```

### Task 2: Phone layout only on mobile platform, deferred phone shell

**Files:**

- Modify: `packages/app/src/app/services/viewport.service.ts`
- Modify: `packages/app/src/app/services/viewport.service.spec.ts`
- Modify: `packages/app/src/app/pages/main/main.html:1-2`
- Modify: `packages/app/src/app/pages/main/main.spec.ts` (`describe('layout')`)

**Interfaces:**

- Produces: `ViewportService.layout: Signal<'phone' | 'tablet' | 'desktop'>` with the rule `platform.isMobile ? 'phone' : (width < 1200 ? 'tablet' : 'desktop')`; `isPhone()` is true exactly when `PlatformService.isMobile`. Every later task gates phone variants on `ViewportService.isPhone()`.

- [ ] **Step 1: Write the failing tests** in `viewport.service.spec.ts` (provide `PlatformService` as `{ isMobile, isDesktop, platform }` per test):

```ts
it('is phone on mobile platform at any width', () => {
  // isMobile: true; tablet query matches; phone query false
  expect(service.layout()).toBe('phone');
});
it('is never phone on desktop platform, even when the phone-width query matches', () => {
  // isMobile: false; phone query true
  expect(service.layout()).toBe('tablet');
});
it('is tablet on desktop between 768 and 1199.98px', () => {
  /* tablet query true */ expect(service.layout()).toBe('tablet');
});
it('is desktop on desktop at 1200px and wider', () => {
  /* no query */ expect(service.layout()).toBe('desktop');
});
```

Replace the existing "is phone when only the phone query matches" test (it encodes the old rule).

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/services/viewport.service.spec.ts`
Expected: FAIL on the desktop/phone-query case.

- [ ] **Step 3: Implement** - replace the phone/tablet width watchers in `layout` with one `(max-width: 1199.98px)` watcher (`TABLET_MAX_WIDTH`); keep `PHONE_MAX_WIDTH` exported only if something else imports it (grep; remove if unused). `isTouch` unchanged.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS.

- [ ] **Step 5: Defer the phone shell** - in `main.html` change the phone branch to `@defer (when isPhone()) { <app-phone-main /> }` inside the existing `@if (isPhone())`, so the desktop branch is untouched. Keep `PhoneMain` in `Main.imports` and make sure nothing else in `Main` references `PhoneMain` eagerly.

- [ ] **Step 6: Adjust `main.spec.ts`** - the "renders only the phone shell on phone screens" test must await the deferred block: `const [block] = await fixture.getDeferBlocks(); await block.render(DeferBlockState.Complete);` before asserting `app-phone-main` exists. Add: `it('does not render the phone shell on desktop')` asserting `fixture.getDeferBlocks()` yields no rendered `app-phone-main` while `isPhone` is false.

- [ ] **Step 7: Run** `npm test --workspace=packages/app -- --include src/app/pages/main/main.spec.ts` - Expected: PASS. Then `npm run build` and confirm the build output lists a separate lazy chunk containing `phone-main` (look for a chunk name or grep the chunk for `app-phone-main`).

- [ ] **Step 8: Commit**

```bash
git add packages/app/src/app/services/viewport.service.ts packages/app/src/app/services/viewport.service.spec.ts packages/app/src/app/pages/main/main.html packages/app/src/app/pages/main/main.spec.ts
git commit -m "#397: phone layout only on mobile platform, defer phone shell"
```

### Task 3: Details modal - full screen on mobile, title-only header, scrollable tabs

**Files:**

- Modify: `packages/app/src/app/services/ui-command-handler.service.ts:166` (+ the second `TorrentDetails` open at `:407`)
- Modify: `packages/app/src/app/services/ui-command-handler.service.spec.ts`
- Modify: `packages/app/src/app/modals/torrent-details/torrent-details.ts`, `.html:1-60`, `.scss`
- Test: `packages/app/src/app/modals/torrent-details/torrent-details.spec.ts`

**Interfaces:**

- Consumes: `ViewportService.isPhone()` (Task 2), `PlatformService.isMobile`.
- Produces: `TorrentDetails.isPhone: Signal<boolean>` (used by Task 4's template).

- [ ] **Step 1: Write the failing tests**

`ui-command-handler.service.spec.ts`:

```ts
it('opens torrent details full screen at every width on mobile platform', ...)  // expect(modalService.open).toHaveBeenCalledWith(TorrentDetails, expect.objectContaining({ fullscreen: true }))
it('keeps md full screen for torrent details on desktop platform', ...)          // fullscreen: 'md'
```

Cover both `TorrentDetails` open sites.

`torrent-details.spec.ts` (ViewportService mock `{ isPhone: signal(...) }`):

```ts
it('shows only the name and close button in the header on phone', ...)
  // no .bb-header-status-dot, no .bb-hash-chip, no .bb-header-meta; h5.modal-title and the close button exist
it('keeps the full header on desktop', ...)
  // .bb-header-status-dot, .bb-hash-chip and .bb-header-meta exist
it('keeps the close button visible next to a very long name on phone', ...)
  // name of 300 chars; title element has the clamp class; close button is rendered and not inside the title element
it('marks the tab bar scrollable on phone', ...)
  // ul.bb-modal-tabs has class bb-modal-tabs--scroll
it('scrolls the initially requested tab into view on phone', ...)
  // tabToOpen = 'content'; spy Element.prototype.scrollIntoView; after first render expect it called on the Content nav-link with { inline: 'nearest', block: 'nearest' }
it('scrolls the selected tab into view when a tab is clicked on phone', ...)
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/services/ui-command-handler.service.spec.ts --include src/app/modals/torrent-details/torrent-details.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement**
  - Command handler: inject `PlatformService`; `fullscreen: this.platform.isMobile ? true : 'md'` at both open sites.
  - `TorrentDetails`: `public readonly isPhone = inject(ViewportService).isPhone;`. Header: wrap the status dot and the whole `.bb-header-meta` block in `@if (!isPhone())`.
  - Tabs: add `[class.bb-modal-tabs--scroll]="isPhone()"`; give each nav-link a template ref and, in an `effect` reacting to `activeTabId()` and `isPhone()`, call `scrollIntoView({ inline: 'nearest', block: 'nearest' })` on the active link after render (`afterRenderEffect` or `afterNextRender` inside the effect).
  - SCSS `.bb-modal-tabs--scroll`: `flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; &::-webkit-scrollbar { display: none; }`, nav items `flex: 0 0 auto; white-space: nowrap`. Header title keeps its single-line clamp; the close button `flex-shrink: 0`.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/services/ui-command-handler.service.ts packages/app/src/app/services/ui-command-handler.service.spec.ts packages/app/src/app/modals/torrent-details/torrent-details.ts packages/app/src/app/modals/torrent-details/torrent-details.html packages/app/src/app/modals/torrent-details/torrent-details.scss packages/app/src/app/modals/torrent-details/torrent-details.spec.ts
git commit -m "#397: full screen details on mobile with title-only header and scrollable tabs"
```

### Task 4: Shared footer action list and phone Actions sheet

**Files:**

- Create: `packages/app/src/app/modals/torrent-details/torrent-details-footer.model.ts`
- Create: `packages/app/src/app/modals/torrent-details/torrent-details-footer.model.spec.ts`
- Modify: `packages/app/src/app/modals/torrent-details/torrent-details.ts`, `.html:84-` (footer), `.scss`
- Modify: `packages/app/public/i18n/us.json`, `hu.json`
- Test: `packages/app/src/app/modals/torrent-details/torrent-details.spec.ts`

**Interfaces:**

- Consumes: `TorrentDetails.isPhone` (Task 3), `TorrentDetailsActionsService`, `TorrentDetailsDataService.localPath()`, `BbBottomSheet` (`[(open)]`, `[title]`).
- Produces:

```ts
export interface DetailsFooterAction {
  id: string; // 'resume' | 'pause' | 'force-resume' | 'open-path' | 'set-save-path' | 'set-download-path' | 'export-torrent-file' | 'rename' | 'change-category' | 'change-tags' | 'transfer-limits' | 'share-limits' | 'force-recheck' | 'force-reannounce'
  labelKey: string; // existing translation keys used by the dropdown items today
  icon: IconDefinition;
  disabled: boolean;
  run: () => void;
}
export interface DetailsFooterGroup {
  id: 'control' | 'files' | 'manage' | 'transfer' | 'maintenance';
  labelKey: string; // existing group keys (footer.control, footer.files, general.button.manage, footer.transfer, footer.maintenance)
  icon: IconDefinition;
  actions: DetailsFooterAction[];
}
export function buildDetailsFooterGroups(
  actions: TorrentDetailsActionsService,
  hasLocalPath: boolean,
): DetailsFooterGroup[];
```

- [ ] **Step 1: Write the failing model tests** in `torrent-details-footer.model.spec.ts`:

```ts
it('lists the five groups in footer order', ...)       // ids: ['control','files','manage','transfer','maintenance']
it('lists every action the desktop dropdowns offer', ...) // flattened ids equal the 14 ids above, in dropdown order
it('disables open path when there is no local path', ...) // buildDetailsFooterGroups(actions, false) -> 'open-path'.disabled === true; with true -> false
it('runs the matching actions service method', ...)   // run() of 'force-recheck' calls actions.forceRecheck once; same for 'rename' -> actions.rename
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/modals/torrent-details/torrent-details-footer.model.spec.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `buildDetailsFooterGroups`** with the labels, icons and order of today's footer dropdowns (`torrent-details.html` lines 84-260). The open-path label key keeps its current conditional choice (read it from the template).

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Write the failing component tests** in `torrent-details.spec.ts`:

```ts
it('renders the desktop dropdowns from the shared groups', ...)   // 5 [ngbDropdown] in .modal-footer on desktop, Close button present
it('shows one Actions button and Delete on phone, no dropdowns and no Close', ...)
it('opens the Actions sheet with every group as a section on phone', ...)
  // click Actions -> app-bb-bottom-sheet open; 5 section labels; 14 action buttons
it('runs the action and closes the sheet when an action is tapped', ...)
```

- [ ] **Step 6: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/modals/torrent-details/torrent-details.spec.ts`
Expected: FAIL

- [ ] **Step 7: Implement**
  - `TorrentDetails`: `public readonly footerGroups = computed(() => buildDetailsFooterGroups(this.actionsService, !!this.dataService.localPath()));`, `public readonly actionsSheetOpen = signal(false);`, `public runFooterAction(action: DetailsFooterAction): void` (runs it unless disabled, then closes the sheet).
  - Desktop footer: render the dropdowns with `@for (group of footerGroups())`, keeping today's markup, classes and disabled styling. Delete and Close unchanged.
  - Phone footer (`@if (isPhone())`): an "Actions" button (`components.modals.torrent-details.footer.actions`, us: "Actions", hu: "Műveletek") opening `app-bb-bottom-sheet`, sections styled like the phone "More" sheet (`phone-action-bar.html` / `.bb-more__*`); Delete button as today; no Close.

- [ ] **Step 8: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add packages/app/src/app/modals/torrent-details packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: shared details footer actions and phone actions sheet"
```

### Task 5: General tab width-adaptive layout

**Files:**

- Modify: `packages/app/src/app/modals/torrent-details/general/general.scss` (`.bb-general`, `.bb-hero-top`, `.bb-hero-kpis`, `.bb-hero-kpi*`, `.bb-rows`/`.bb-row`, `.bb-cells`/`.bb-cell`)
- Modify (only if a wrapper element is needed for the container): `general.html`

**Interfaces:**

- Consumes/produces: none (pure styling).

- [ ] **Step 1: Make the cards query containers** - `container-type: inline-size` on each card body that holds `.bb-hero-kpis`, `.bb-rows` and `.bb-cells` (name them, e.g. `container-name: bb-card`).

- [ ] **Step 2: Hero card**
  - `.bb-hero-kpis`: 4 columns by default; `@container (max-width: 640px)` -> 2 columns; `@container (max-width: 300px)` -> 1 column. Tile children `min-width: 0`; secondary line wraps (`white-space: normal`, `overflow-wrap: anywhere` only on the sub line).
  - `.bb-hero-top`: `@container (max-width: 520px)` -> `flex-direction: column; align-items: flex-start`; the state text drops its `nowrap`/ellipsis and right alignment there.

- [ ] **Step 3: Key-value rows** - `.bb-row`: `@container (max-width: 480px)` -> `grid-template-columns: 1fr; gap: 2px`; value `word-break: normal; overflow-wrap: anywhere` so paths break at any point but plain words do not split.

- [ ] **Step 4: Cell grids** - `.bb-cells`: 3 columns default; `@container (max-width: 560px)` -> 2; `@container (max-width: 340px)` -> 1. Fix the `:nth-child(-n + 3)` top-border rule per column count (`-n + 2`, `-n + 1`). Values: `overflow-wrap: break-word` (no `break-all`), so dates like `2026-12-05 20:53` wrap at the space, not inside numbers.

- [ ] **Step 5: Verify manually** - `npm run start:phone`, `npm run start:tablet` and a desktop window dragged to 768px and maximised; open a torrent's General tab in each. Pass when: all four hero tiles fully visible (2x2 on phone), state text under the percentage on phone, Torrent card label above value on phone, Transfer/Information in 1-2 columns on phone with no date split inside numbers, no horizontal scrollbar on the modal body, and the maximised desktop view identical to before (compare with a screenshot taken before the change).

- [ ] **Step 6: Run** `npm run lint` - Expected: no warnings. Run `npm test --workspace=packages/app -- --include src/app/modals/torrent-details/general/general.spec.ts` - Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/app/src/app/modals/torrent-details/general
git commit -m "#397: width-adaptive general tab cards"
```

### Task 6: Tracker cards on phone

**Files:**

- Modify: `packages/app/src/app/modals/torrent-details/trackers/trackers-list/trackers-list.ts`, `.html`, `.scss`
- Test: `packages/app/src/app/modals/torrent-details/trackers/trackers-list/trackers-list.spec.ts`

**Interfaces:**

- Consumes: `QbTorrentTracker` (`url`, `status`, `num_seeds`, `num_leeches`, `num_peers`, `num_downloaded`, `msg`).
- Produces: `TrackersList.count(value: number): string` - `'-'` for negative or non-finite, otherwise the number as text.

- [ ] **Step 1: Write the failing tests**

```ts
it('renders one card per tracker with url and status', ...)            // [data-testid=tracker-card] count, url text, status text keeps text-success/text-danger
it('shows seeds, leeches, peers and downloaded with their labels', ...) // values 1270/52/1/3410 in that order; labels from col-def.num_seeds/num_leeches/num_peers/num_downloaded
it('shows - for -1 values', ...)                                       // num_peers: -1 -> '-'
it('shows the tracker message only when present', ...)
it('keeps the loading and empty messages', ...)                         // existing testids trackers-loading / trackers-empty
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/modals/torrent-details/trackers/trackers-list/trackers-list.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement** the card from the spec sketch: header (url wrapping with `overflow-wrap: anywhere`, status line), divider, a 4-column stat row (Font Awesome icon above value above label; labels reuse `components.modals.torrent-details.trackers.col-def.*`), optional message. Card style matches the phone torrent cards (`torrent-card-list.scss`). `data-testid="tracker-card"`.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/modals/torrent-details/trackers/trackers-list
git commit -m "#397: tracker cards on phone"
```

### Task 7: Peer cards on phone

**Files:**

- Modify: `packages/app/src/app/modals/torrent-details/peers/peers-list/peers-list.ts`, `.html`, `.scss`
- Test: `packages/app/src/app/modals/torrent-details/peers/peers-list/peers-list.spec.ts`

**Interfaces:**

- Consumes: `QbTorrentPeer` (`ip`, `port`, `client`, `progress`, `dl_speed`, `up_speed`, `connection`, `flags`, `country_code?`); existing `address()`, `percent()`, `speed()`.

- [ ] **Step 1: Write the failing tests**

```ts
it('renders one card per peer with address and client', ...)          // [data-testid=peer-card]; '39.40.28.47:52471'; 'libtorrent/1.2.2.0'
it('shows progress, download, upload and connection', ...)            // '96%', speed(0) for dl, speed(2693) for up, 'BT'; labels from col-def.progress/dl_speed/up_speed/connection
it('shows 0 B/s speeds instead of hiding them', ...)
it('shows the flags row only when flags are present', ...)             // flags '' -> no [data-testid=peer-flags]; 'D P' -> visible text 'D P'
it('shows the country code badge when present', ...)                   // country_code 'hu' -> badge text 'HU'; absent -> no badge
it('wraps a long IPv6 address instead of overflowing', ...)            // address element has class bb-peer-card__addr (styled overflow-wrap: anywhere)
it('keeps the loading and empty messages', ...)
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/modals/torrent-details/peers/peers-list/peers-list.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement** the card from the spec sketch, same structure and styling as Task 6's tracker card (extract the shared stat-row styles into one partial only if both files would otherwise duplicate more than a few rules). Flags row uses `flags_desc` as its `title`.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/modals/torrent-details/peers/peers-list
git commit -m "#397: peer cards on phone"
```

### Task 8: Phone header context and global speed line

**Files:**

- Modify: `packages/app/src/app/pages/main/phone/phone-main/phone-main.ts`, `.html`, `.scss`
- Modify: `packages/app/public/i18n/us.json`, `hu.json`
- Test: `packages/app/src/app/pages/main/phone/phone-main/phone-main.spec.ts`

**Interfaces:**

- Consumes: `ServerStateStoreService.state: Signal<QbServerState | null>` (`free_space_on_disk?`, `dl_info_speed`, `up_info_speed`, `dl_info_data`, `up_info_data`), `ServerStoreService.currentServer`, `formatBytes`, `formatBytesPerSec`.
- Produces: `PhoneMain.freeSpace: Signal<string | null>` (`null` when `free_space_on_disk` is undefined), `PhoneMain.speeds: Signal<{ down: string; up: string } | null>`.

- [ ] **Step 1: Write the failing tests**

```ts
it('shows the server name and free space in the header', ...)  // state { free_space_on_disk: 189_000_000_000 } -> name + '176.02 GiB free' style text via 'pages.main.phone.free-space'
it('hides the free space line until the server reports it', ...) // free_space_on_disk undefined -> no [data-testid=phone-free-space]
it('shows global download and upload speed above the list', ...) // [data-testid=phone-speeds] contains speed(dl_info_speed) and speed(up_info_speed)
it('hides the speed line when there is no server state', ...)
it('keeps the search usable', ...)                              // typing in [data-testid=phone-search] calls filterService.setSearch
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/pages/main/phone/phone-main/phone-main.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement** - header title block with server name and `{{ 'pages.main.phone.free-space' | translate: { size } }}` (us: "{{size}} free", hu: "{{size}} szabad"); a thin `[data-testid=phone-speeds]` row above `app-torrent-card-list` with arrows and speeds (session totals in parentheses if they fit, builder's call). Search: keep the inline field or collapse to an icon that expands (builder's call) as long as the "keeps the search usable" test holds.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/pages/main/phone/phone-main packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: server context and speed line in phone header"
```

### Task 9: Drawer server switcher

**Files:**

- Modify: `packages/app/src/app/pages/main/phone/phone-main/phone-main.ts`, `.html`, `.scss`
- Modify: `packages/app/public/i18n/us.json`, `hu.json`
- Test: `packages/app/src/app/pages/main/phone/phone-main/phone-main.spec.ts`

**Interfaces:**

- Consumes: `ServerStoreService.servers: Signal<ServerRecord[]>`, `ServerStoreService.currentServerId: Signal<string | null>`, `CommandBusService.emit({ type: 'UI_SERVER_SWITCH', id })`.
- Produces: `PhoneMain.switchServer(id: string): void`.

- [ ] **Step 1: Write the failing tests**

```ts
it('lists every configured server at the top of the drawer', ...)   // [data-testid=drawer-server] count === servers().length, above app-status
it('highlights the active server', ...)                              // active item has class bb-drawer__server--active
it('switches server and closes the drawer when another server is tapped', ...) // emit called with { type: 'UI_SERVER_SWITCH', id: 'b' }; drawerOpen() false
it('only closes the drawer when the active server is tapped', ...)   // emit not called; drawerOpen() false
it('shows the server url under its name', ...)
```

- [ ] **Step 2: Run to verify they fail**

Run: `npm test --workspace=packages/app -- --include src/app/pages/main/phone/phone-main/phone-main.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement** - a server list section (`pages.main.phone.drawer.servers`, us: "Servers", hu: "Szerverek") between the drawer head and `app-status`; each item name + host:port; `switchServer(id)` emits only when `id !== currentServerId()`, always closes the drawer.

- [ ] **Step 4: Run to verify they pass** (same command). Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/app/src/app/pages/main/phone/phone-main packages/app/public/i18n/us.json packages/app/public/i18n/hu.json
git commit -m "#397: server switcher in phone drawer"
```

### Task 10: Full verification

- [ ] **Step 1:** `npm run lint` - Expected: 0 warnings, 0 errors.
- [ ] **Step 2:** `npm test` - Expected: all workspaces pass.
- [ ] **Step 3:** `npm run build:ui` - Expected: succeeds; the phone shell is in its own lazy chunk.
- [ ] **Step 4:** Manual pass in `npm run start:phone`, `npm run start:tablet` (both phone UI) and desktop (`npm start`, maximised and at 768px): header context, drawer switch, details modal header/tabs/Actions sheet, General tab cards, Trackers and Peers cards. Desktop maximised looks as before.
