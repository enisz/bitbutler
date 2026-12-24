# Mobile-first redesign, part 6: Open minors - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the deferred minors 4, 7, 8, 9, 12, 15, 16, 17 and 19 of the decisions file, and prove by mutation that the tests written without a RED run (plan 2 task 5, plan 3 tasks 1-2) can fail.

**Architecture:** Nine small, independent fixes in the Angular renderer (`packages/app`), each with its own tests, plus one verification-only task. No IPC or main-process change. Minor 14 and `viewport-fit=cover` are out of scope: they only matter in a future Capacitor build (owner decision, 2026-12-24).

**Tech Stack:** Angular 22 (zoneless, signals), Vitest via `ng test`, ngx-translate, ng-bootstrap.

**Spec:** `docs/superpowers/2026-12-22-mobile-first-decisions.md` (section "Deferred minors" and "Owner review and follow-up fixes") - read it first. Background: `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`.

## Global Constraints

- Branch `397-mobile-first-redesign`. Commits `#397: <short description>`. Never add Claude attribution (no `Co-Authored-By`, no session links, no "Generated with" footer).
- Use `-` (hyphen), never an em dash, in code comments, strings, commits and docs.
- New i18n keys go in both `packages/app/public/i18n/us.json` and `hu.json`.
- Toast rules (CLAUDE.md "Toasts"): the message is the variable detail only (a quoted name), or, with no detail, one short sentence-case sentence ending in a period that does not restate the title.
- Zero lint warnings (`npm run lint`); `npm test` green after every task.
- Single spec: `cd packages/app && npx ng test --watch=false --include=<path to spec>`.
- When editing files with Python on Windows, write with `newline='\n'` (the repo is LF).
- Do not commit `packages/app/src/app/app.html` (the owner's local DEV ribbon change) or `build/debug.log`. Do not push; the owner pushes.
- Do not remove `docs/` in this plan.

## Review Focus

- A magnet link without `dn=` that is already on the server: the toast has the title and the sentence "Nothing was added.", never an empty message. (Task 3, test `a duplicate without a name says nothing was added`.)
- A magnet link with a base32 `btih` (32 characters): it is matched to the torrent in the list like a hex one. (Task 3, test `reads a base32 btih as lowercase hex`.)
- Several magnet links in one add, some already on the server: each duplicate gets its own toast; the new ones are added. (Task 3, test `link mode enqueues one job per link`.)
- Keyboard user in the server picker: arrow keys move the choice without switching servers; Enter switches. (Task 2 tests.)
- Narrow window, Settings: open a pane, go back - the menu is where it was scrolled to and the qBittorrent preferences are not fetched again. (Task 7 tests.)
- Cards view with a filter that hides some torrents: the Selection widget shows "selected / shown" for the cards, not the grid's last count. (Task 1 test.)

---

### Task 1: Selection widget counts the cards (minor 4)

The status bar "Selection" widget shows `selectedCount() / filteredCount()`. `filteredCount` is `GridViewStoreService.filteredCount`, written only by the grid (`pages/main/grid/grid.ts:294`), so in Cards view it keeps the grid's last value.

**Files:**

- Modify: `packages/app/src/app/pages/main/server-state/server-state.ts:87`
- Test: `packages/app/src/app/pages/main/server-state/server-state.spec.ts`

**Interfaces:**

- Consumes: `TorrentListStateService.view(): 'grid' | 'cards'`, `FilterService.filtered(): Torrent[]`, `GridViewStoreService.filteredCount`.
- Produces: `ServerState.filteredCount: Signal<number>` - a `computed`: in `'cards'` view `filterService.filtered().length`, otherwise `gridViewStoreService.filteredCount()`.

- [ ] **Step 1: Write the failing tests** in `server-state.spec.ts`. Add providers `{ provide: TorrentListStateService, useValue: { view } }` (`view = signal<'grid' | 'cards'>('grid')`) and `{ provide: FilterService, useValue: { filtered } }` (`filtered = signal([{}, {}, {}])`), keeping the existing `GridViewStoreService` mock (`filteredCountSignal`).
  - `the selection widget uses the grid count in grid view`: `filteredCountSignal.set(7)` → `component.filteredCount()` is `7`.
  - `the selection widget counts the shown cards in cards view`: `view.set('cards')`, `filteredCountSignal.set(7)` → `component.filteredCount()` is `3`; then `filtered.set([{}])` → `1`.
- [ ] **Step 2: Run** the spec → the cards test FAILS (returns 7).
- [ ] **Step 3: Implement** the `computed` described in Interfaces.
- [ ] **Step 4: Run** the spec → PASS.
- [ ] **Step 5: Commit** `#397: selection widget counts the cards in cards view`.

### Task 2: Server picker - arrows move, click or Enter chooses (minor 8)

Today `choose(event, id)` (`modals/server-picker/server-picker.ts:32`) runs on every click event of a radio input. Arrow keys on a radio group also fire `click` on the newly checked input, so browsing with the arrows switches servers and closes the picker. Decision: a pointer click (mouse or touch, `event.detail > 0`) or Enter chooses; arrow keys and Space only move the radio selection.

**Files:**

- Modify: `packages/app/src/app/modals/server-picker/server-picker.ts`, `server-picker.html`
- Test: `packages/app/src/app/modals/server-picker/server-picker.spec.ts`

**Interfaces:**

- Produces: `protected choose(event: MouseEvent, id: string): void` - returns at once unless `event.target` is an `HTMLInputElement` and `event.detail > 0`; otherwise calls `confirm(id)`. `protected confirm(id: string): void` - emits `{ type: 'UI_SERVER_SWITCH', id }` only when `id !== currentServerId()`, then `activeModal.close()`. Template: each `app-bb-radio` gets `(keydown.enter)="confirm(server.id)"` next to its `(click)`.

- [ ] **Step 1: Update and add tests.** jsdom's `input.click()` sends `detail: 0`, which now means keyboard; add a helper `pointerClick(el: HTMLElement)` that dispatches `new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })`, and a helper `pressEnter(el)` that dispatches `new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })`.
  - Change `choosing another server emits UI_SERVER_SWITCH and closes` and `choosing the active server only closes` to use `pointerClick(radios()[i])` (same assertions as today).
  - New `arrow keys move the choice without switching or closing`: `radios()[0].click()` (detail 0) → `emit` not called, `modal.close` not called.
  - New `Enter chooses the focused server`: `pressEnter(radios()[0])` → `emit` called once with `{ type: 'UI_SERVER_SWITCH', id: 'a' }`, `modal.close` called.
  - New `Enter on the active server only closes`: `pressEnter(radios()[1])` → `emit` not called, `modal.close` called.
- [ ] **Step 2: Run** the spec → the arrow-keys and Enter tests FAIL.
- [ ] **Step 3: Implement** per Interfaces. Update the comment above `choose` to say why `detail` is checked.
- [ ] **Step 4: Run** the spec → PASS.
- [ ] **Step 5: RED check of the plan 2 task 5 tests** (they were never seen failing). One mutation at a time, run the spec, confirm the named test fails, then `git checkout -- <file>`:
  - In `server-picker.html` change `[sub]="server.url"` to `[sub]="''"` → `lists every server with its URL` fails.
  - In `server-picker.html` change `[value]="currentServerId()"` to `[value]="null"` → `marks the active server` fails.
  - In `server-picker.ts` `manage()` remove the `setTimeout(...)` line → `Manage servers closes, then emits UI_MANAGE_SERVERS` fails.
  - If a test does not fail, fix that test so it would, and say so in the commit message.
- [ ] **Step 6: Run** `npm test` and `npm run lint`. **Commit** `#397: server picker switches on click or Enter, not on arrow keys`.

### Task 3: Duplicate notice for folder and magnet adds (minor 9)

`DuplicateTorrentNoticeService.show(hash, name)` (`services/duplicate-torrent-notice.service.ts`) only offers "Open Details" and selects the torrent when it gets a hash, and shows `""` as the message when it gets no name. The job payload built in `modals/add-torrent/add-torrent.ts` (around lines 379-400) has no `infoHash` in folder mode (although `ScannedTorrentEntry.hash` has it) and neither `infoHash` nor `displayName` in link mode, where all links go in one job.

Decisions:

- Folder mode: pass `infoHash: entry.hash ?? undefined`.
- Link mode: one job per link (as folder mode does per file), each with `infoHash` and `displayName` read from the link; the same `sharedOptions` as today on every job. A non-magnet URL gets neither.
- No name: the message is the new string `services.duplicate-torrent.nothing-added` - EN "Nothing was added.", HU "Semmi nem került hozzáadásra.".

**Files:**

- Create: `packages/app/src/app/utils/magnet.ts`, `packages/app/src/app/utils/magnet.spec.ts`
- Modify: `packages/app/src/app/modals/add-torrent/add-torrent.ts`, `packages/app/src/app/services/duplicate-torrent-notice.service.ts`, `packages/app/public/i18n/us.json`, `hu.json`
- Test: `packages/app/src/app/modals/add-torrent/add-torrent.spec.ts`, `packages/app/src/app/services/duplicate-torrent-notice.service.spec.ts`

**Interfaces:**

- Produces: `export function parseMagnet(link: string): { infoHash: string | null; name: string | null }` in `utils/magnet.ts`. `infoHash` comes from the first `xt=urn:btih:<value>` parameter: 40 hex characters → lowercased; 32 base32 characters (RFC 4648 alphabet `A-Z2-7`, case-insensitive) → decoded to 20 bytes and returned as 40 lowercase hex characters; anything else (including `urn:btmh:`) → `null`. `name` is the URL-decoded `dn` parameter (`+` as space), or `null`. A string that does not start with `magnet:?` (case-insensitive) → both `null`. Use `URLSearchParams` on the part after `magnet:?`.

- [ ] **Step 1: Write the failing `magnet.spec.ts`:**
  - `reads a hex btih as lowercase`: `parseMagnet('magnet:?xt=urn:btih:ABCDEF0123456789ABCDEF0123456789ABCDEF01')` → `{ infoHash: 'abcdef0123456789abcdef0123456789abcdef01', name: null }`.
  - `reads a base32 btih as lowercase hex`: `parseMagnet('magnet:?xt=urn:btih:VPG66AJDIVTYTK6N54ASGRLHRGV433YB')` → `infoHash` `'abcdef0123456789abcdef0123456789abcdef01'` (the base32 of those 20 bytes); the lowercase form `vpg66ajdivtytk6n54asgrlhrgv433yb` gives the same.
  - `reads the display name`: `parseMagnet('magnet:?xt=urn:btih:<40 hex>&dn=Ubuntu+26.04%20ISO')` → `name` `'Ubuntu 26.04 ISO'`.
  - `returns nulls for a v2-only link, an http URL and garbage`: `'magnet:?xt=urn:btmh:1220' + 'a'.repeat(64)`, `'https://example.com/a.torrent'`, `'hello'` → each `{ infoHash: null, name: null }`.
- [ ] **Step 2: Run** → FAIL (module missing). **Step 3: Implement** `parseMagnet`. **Step 4: Run** → PASS.
- [ ] **Step 5: Write the failing add-torrent tests** (find the existing link-mode and folder-mode submit tests in `add-torrent.spec.ts` and follow their setup):
  - `link mode enqueues one job per link`: two lines, one magnet with `dn=Alpha` and a hex btih, one `https://example.com/b.torrent` → `enqueue` called twice; first payload has `add.urls` `[<magnet>]`, `infoHash` the lowercase hash, `displayName` `'Alpha'`; second has `add.urls` `['https://example.com/b.torrent']` and no `infoHash`/`displayName`.
  - `folder mode passes the hash of each entry`: an entry with `hash: 'abc'` → its payload has `infoHash: 'abc'`; an entry with `hash: null` → `infoHash` undefined.
  - Update any existing test that expected one job for several links.
- [ ] **Step 6: Write the failing notice test** in `duplicate-torrent-notice.service.spec.ts`: `a duplicate without a name says nothing was added` - `show(null, '')` → the toast message is `'services.duplicate-torrent.nothing-added'` (translated through the spec's translate mock as the existing tests do).
- [ ] **Step 7: Run** both specs → the new tests FAIL.
- [ ] **Step 8: Implement:** in `add-torrent.ts` link branch loop over `this.getMagnetLinks()` and enqueue one job per link with `parseMagnet(link)`'s fields (omit a field that is `null`); in the folder branch add `infoHash: entry.hash ?? undefined`; in `show()` use `this.translateService.instant('services.duplicate-torrent.nothing-added')` as the message when `shownName` is empty; add the two i18n strings.
- [ ] **Step 9: Run** both specs → PASS. Run `npm test`, `npm run lint`.
- [ ] **Step 10: Commit** `#397: open details and a message for folder and magnet duplicates`.

### Task 4: Servers manager loads the server list (minor 17)

Only the login page and the main page call `ServerStoreService.refresh()`. Opening Settings after a dev reload shows an empty Servers list.

**Files:**

- Modify: `packages/app/src/app/components/managers/servers-manager/servers-manager.ts`
- Test: `packages/app/src/app/components/managers/servers-manager/servers-manager.spec.ts`

**Interfaces:**

- Consumes: `ServerStoreService.refresh(): Promise<void>`.
- Produces: `ServersManager` calls `void this.serverStoreService.refresh()` once, in its constructor.

- [ ] **Step 1: Write the failing test:** add `refresh: vi.fn().mockResolvedValue(undefined)` to the `ServerStoreService` mock; test `loads the server list when it opens` - after creating the component, `refresh` was called once.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test` (other specs that create `ServersManager`, e.g. the manage-servers modal or settings shell, may need `refresh` in their mocks), `npm run lint`. **Commit** `#397: servers manager loads the server list itself`.

### Task 5: Two weak tests (minors 15 and 16)

**Files:**

- Test: `packages/app/src/app/modals/torrent-details/torrent-details.spec.ts` (test `phone footer uses the short labels, the More sheet the full ones`, around line 260)
- Test: `packages/app/src/app/services/torrent-list-state.service.spec.ts` (test `sorts 12000 torrents in under 50 ms`, around line 130)

- [ ] **Step 1: Minor 15.** Extend the phone test: after the short-label assertions, click `[data-action-id="more"]`, `fixture.detectChanges()`, then query the sheet item with `document.querySelector('[data-menu-action-id="resume"]')` (the sheet may render outside the fixture) and assert its text contains `'components.modals.torrent-details.general.resume'`, and the `pause` item contains `'components.modals.torrent-details.general.pause'`. Clean up any element left in `document.body` in `afterEach` if the sheet renders there.
- [ ] **Step 2: RED check:** in `torrent-details-footer.model.ts` `toPhoneActions`, change the More action's `groups` to `[]` → the test fails; restore with `git checkout -- <file>`.
- [ ] **Step 3: Minor 16.** Rename the test to `sorts 12000 torrents without a quadratic slowdown` and raise the bound to `500` ms, with a one-line comment: the bound only catches an accidental O(n^2) sort, not normal CI jitter.
- [ ] **Step 4: Stale name.** In `torrent-details.spec.ts` rename `header X dismisses, so the dirty guard runs` to `header X dismisses the dialog` (the dirty guard was removed on 2026-12-24; the assertions stay).
- [ ] **Step 5: Run** both specs → PASS. **Commit** `#397: test the phone More sheet labels, relax the sort timing test`.

### Task 6: RED checks for plan 3 tasks 1-2 (verification only)

These tests were written without being seen to fail. For each mutation: apply it, run the spec, confirm the named test fails, restore with `git checkout -- <file>`. Only commit if a test had to be fixed.

Specs: `packages/app/src/app/modals/torrent-details/torrent-details-footer.model.spec.ts` and `torrent-details.spec.ts`.

- [ ] **Step 1: Footer model** (`torrent-details-footer.model.ts`):
  - In `toDesktopActions` drop `danger: true` from Delete (edit `deleteAction`) → `gives one action per group plus a danger Delete` fails.
  - In `toDesktopActions` drop the Delete action from the result → `gives one action per group plus a danger Delete` fails.
  - In `toPhoneActions` swap the order of Start and Stop → `gives Start, Stop, Delete, More in that order` fails.
  - Make `toDesktopActions` set `disabled: false` on every item regardless of input → `keeps disabled flags and explains them` fails.
- [ ] **Step 2: Details header and tabs** (`torrent-details.html`, `torrent-details.ts`):
  - Remove the `@if (!isPhone())` around the hash/size/added line → `phone shows only the name and close` fails.
  - Remove the `scrollIntoView` call in the tab selection code → `selecting a tab scrolls it into view` fails.
  - Remove `[spread]="true"` from the footer bar → `desktop footer shows five groups and Delete over the full width, with no Close` fails.
- [ ] **Step 3:** If any test stayed green under its mutation, fix that test so it fails, run the spec green, and commit `#397: make <test> catch <mutation>`. Otherwise no commit.

### Task 7: Narrow settings keeps its page between menu and pane (minor 7)

`app.routes.ts` has two sibling routes, `settings` and `settings/:pane`, both loading `SettingsPage`. Angular treats them as different routes, so going from the menu (`/pages/settings`) to a pane (`/pages/settings/general`) and back destroys and rebuilds the page: the qBittorrent preferences are fetched again (`loadPreferences` runs in the constructor effect) and the menu loses its scroll position. On top of that the shell hides the menu with `d-none` on a narrow window, and a browser drops the scroll position of a `display: none` element, so the menu needs its scroll position kept by hand even when the page survives.

Decision: one `settings` route with componentless children, so `SettingsPage` stays alive and reads the pane from its child route; the shell remembers the menu's scroll position.

**Files:**

- Create: `packages/app/src/app/pages/settings/settings.routes.ts`, `packages/app/src/app/pages/settings/settings.routes.spec.ts`
- Modify: `packages/app/src/app/app.routes.ts`, `packages/app/src/app/pages/settings/settings-page.ts`, `packages/app/src/app/pages/settings-shell/settings-shell.ts`, `settings-shell.html`
- Test: `packages/app/src/app/pages/settings/settings-page.spec.ts`, `packages/app/src/app/pages/settings-shell/settings-shell.spec.ts`

**Interfaces:**

- Produces: `export const SETTINGS_CHILD_ROUTES: Routes = [{ path: '', children: [] }, { path: 'torrent-list-grid', redirectTo: 'torrent-list' }, { path: ':pane', children: [] }]` in `settings.routes.ts`. `app.routes.ts` replaces the `settings`, `settings/torrent-list-grid` and `settings/:pane` entries with one `{ path: 'settings', loadComponent: SettingsPage (as today), children: SETTINGS_CHILD_ROUTES }`; the two `qb-settings` redirects stay as they are.
- Produces: `SettingsPage.paneParam` reads `route.snapshot.firstChild?.paramMap.get('pane') ?? null`, re-read on every `NavigationEnd` from `Router.events` (`toSignal(router.events.pipe(filter(e => e instanceof NavigationEnd), startWith(null), map(...)), { initialValue: null })` - `requireSync` is not needed). Everything else in `SettingsPage` stays.
- Produces: `SettingsShell` keeps `private navScrollTop = 0`, updated from the `(scroll)` event of the `.bb-settings__nav` element (add `#nav` to it), and restores `nav.scrollTop = navScrollTop` with `afterRenderEffect` when `activePane()` turns `null` on a narrow window.

- [ ] **Step 1: Write the failing route test** `settings.routes.spec.ts`: with `provideRouter([{ path: 'settings', component: StubPage, children: SETTINGS_CHILD_ROUTES }])` and `RouterTestingHarness`, navigate to `/settings`, keep the routed component instance, navigate to `/settings/general`, then back to `/settings`; test `keeps the same page between the menu and a pane` - all three instances are the same object (`toBe`). Second test `redirects the old torrent-list-grid pane`: navigating to `/settings/torrent-list-grid` ends at URL `/settings/torrent-list`.
- [ ] **Step 2: Run** → FAIL (module missing). **Step 3: Create** `settings.routes.ts` and use it in `app.routes.ts`. **Step 4: Run** → PASS.
- [ ] **Step 5: Update `settings-page.spec.ts`:** the `ActivatedRoute` mock becomes `{ snapshot: { firstChild: { paramMap } } }` with a mutable `paramMap`, and the `Router` mock gets `events: new Subject()`; the helper that today pushes into `paramMap$` sets the child's `paramMap` and emits `new NavigationEnd(1, url, url)`. All existing tests must keep their assertions. Run → FAIL until Step 6.
- [ ] **Step 6: Implement** the `paneParam` change in `settings-page.ts`. Run the spec → PASS.
- [ ] **Step 7: Write the failing shell test** in `settings-shell.spec.ts` (narrow layout, as the existing narrow tests set it up): `keeps the menu scroll position after a pane is closed` - set `nav.scrollTop = 120` and dispatch a `scroll` event on it, open a pane, set `nav.scrollTop = 0` (what a browser does to a hidden element), close the pane, `await fixture.whenStable()` → `nav.scrollTop` is `120`.
- [ ] **Step 8: Run** → FAIL. **Step 9: Implement** per Interfaces. **Step 10: Run** → PASS.
- [ ] **Step 11: Run** `npm test`, `npm run lint`. **Commit** `#397: settings keeps its page and menu scroll between menu and pane`.

### Task 8: Dropdowns open on the roomier side when neither fits (minor 12)

`fitToViewportModifier` (`utils/dropdown-popper.ts`) caps a menu's height to the room on the side Popper's `flip` chose. When the menu fits on neither side, `flip` keeps the preferred placement even if that side has only a few pixels, so the menu opens very short.

Decision: after `flip`, if the menu does not fit on the chosen side and the opposite side has more room, switch to the opposite side once per update; the height cap then applies there as today.

**Files:**

- Modify: `packages/app/src/app/utils/dropdown-popper.ts`
- Test: `packages/app/src/app/utils/dropdown-popper.spec.ts`

**Interfaces:**

- Consumes: Popper's `detectOverflow(state, { placement })`, which measures the overflow as if the popper were at that placement.
- Produces: inside `fn`: `room(placement) = rects.popper.height - overflow[side] - MARGIN`, with `overflow = detect(state, { placement })` and `side = 'top'` for `top*` placements, else `'bottom'`. When `room(current) < rects.popper.height` and `room(opposite) > room(current)` and `state.modifiersData.bbFitToViewport.switched` is not set: set `switched = true`, `state.placement = opposite` (same alignment: `top-start` ↔ `bottom-start`, `top` ↔ `bottom`, `top-end` ↔ `bottom-end`), `state.modifiersData.flip._skip = true` (so `flip` does not put it back), `state.reset = true`, and return. Otherwise behave as today. Only `top*`/`bottom*` placements are handled; other placements behave as today.

- [ ] **Step 1: Write the failing tests** (the existing tests pass a fake `detect`; give it the `(state, options)` signature and answer per `options?.placement ?? state.placement`):
  - `switches to the roomier side when the menu fits on neither`: placement `bottom-start`, popper height 400, bottom room 60, top room 300 → `state.placement` becomes `top-start`, `state.reset` is `true`, `state.modifiersData.flip._skip` is `true`.
  - `stays on its side when the other side is not roomier`: bottom room 300, top room 60, height 400 → placement unchanged, `reset` not set, max-height `300px`-based as today.
  - `switches at most once per update`: with `switched` already set in `modifiersData.bbFitToViewport`, the same input as the first test → placement unchanged.
- [ ] **Step 2: Run** → the new tests FAIL. **Step 3: Implement.** **Step 4: Run** → PASS (old tests included).
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: dropdowns open on the roomier side when neither side fits`.

### Task 9: No "Could not find row" on returning to the list (minor 19)

AG Grid error #4 is "Could not find row id=...", raised when a transaction updates or removes a row id the grid does not have (`lookupNode` in AG Grid's client-side row model). `GridPinService.init(api)` (`pages/main/grid/grid-pin.service.ts`) only stores the api; the grid gets its rows from an `effect`, which runs at the next change detection. A `delta$` emission in between is applied as an incremental transaction against an empty grid, so its updates and removes hit missing rows - most likely when the torrent list page is opened again and polling starts.

Decision: seed the rows at once in `init`, and make the incremental transaction tolerate rows the grid does not have.

**Files:**

- Modify: `packages/app/src/app/pages/main/grid/grid-pin.service.ts`
- Test: `packages/app/src/app/pages/main/grid/grid-pin.service.spec.ts`

**Interfaces:**

- Produces: `init(api)` sets the api and calls `resyncFromFullList(api, torrentStore.torrentsArray(), pinnedTopHashes(), pinnedBottomHashes())` straight away (inside `untracked`); the existing effect stays for pin changes.
- Produces: in `applyIncrementalDelta`, a main-grid `update` or `remove` whose hash `api.getRowNode(hash)` does not find is turned into an `add` (update) or dropped (remove); an `add` whose hash the grid already has becomes an `update`.

- [ ] **Step 1: Write the failing tests** (add `getRowNode: vi.fn((id) => rows.has(id) ? {} : undefined)` to the `api` mock, with a `rows` set the test controls):
  - `seeds the rows in init, before a delta can arrive`: `torrentsArray.set([a, b])`, `service.init(api)` without `TestBed.tick()` → `setGridOption` was called with `('rowData', [a, b])`.
  - `turns an update of a missing row into an add and drops a missing remove`: `rows = {'a'}`; delta `{ add: [], update: [a, c], remove: [d] }` → `applyTransaction` called with `{ add: [c], update: [a], remove: [] }`.
  - `turns an add of an existing row into an update`: `rows = {'a'}`; delta `{ add: [a], update: [], remove: [] }` → `{ add: [], update: [a], remove: [] }`.
- [ ] **Step 2: Run** → the new tests FAIL. **Step 3: Implement.** **Step 4: Run** → PASS (existing tests too; update the mock in them if `getRowNode` is now called).
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: seed the grid rows at once and tolerate missing rows in transactions`.
- [ ] **Step 6: Tell the owner** to check in the real app against a real server: torrent list → Settings → back, with the console open; error #4 should be gone. If it still shows, note it in Task 10 as not fixed.

### Task 10: Record the outcome

**Files:**

- Modify: `docs/superpowers/2026-12-22-mobile-first-decisions.md`

- [ ] **Step 1:** Under "Owner review and follow-up fixes", add a paragraph "Part 6 (2026-12-24 plan)": minors 4, 7, 8, 9, 12, 15, 16, 17 and 19 fixed (one line each, what changed; for 19 whether the owner's check confirmed it); RED checks done for plan 2 task 5 and plan 3 tasks 1-2, and which tests had to be fixed (or "none"). Update the "Still open" line to: minor 14 and `viewport-fit=cover` (for the future Capacitor issue, owner decision), and the items under "Not covered".
- [ ] **Step 2: Run** `npm test` and `npm run lint` once more (both green), then **commit** `#397: record part 6 outcome`. Tell the owner the branch is ready to push.
