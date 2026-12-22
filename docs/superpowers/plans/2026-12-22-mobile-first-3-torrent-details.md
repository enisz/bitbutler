# Mobile-first redesign, part 3: Torrent details - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A torrent details modal that works on every form factor: action bar footer, phone header and scrollable tabs, width-adaptive General tab, list presentations for Trackers/Peers, and a two-line file tree in narrow space.

**Architecture:** One action list (`buildDetailsFooterGroups`) feeds the `bb-action-bar` footer on every form factor. Layout changes inside tabs follow container width. Trackers/Peers choose grid or list by `TorrentListStateService.view()`.

**Tech Stack:** Angular 22 signals, ng-bootstrap, AG Grid, `@angular/cdk/scrolling`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`, section "3. Torrent details". Requires parts 1-2 (`bb-action-bar`, `app-bb-bottom-sheet`, `observeWidth`/`isNarrow`, `PlatformService`, `TorrentListStateService.view`).

## Global Constraints

- New i18n keys in both `us.json` and `hu.json`. Zero lint warnings; `npm test` green after every task.
- Hyphen, never em dash. Commits `#397: <description>`, no Claude attribution.
- Old-branch files via `git show origin/397-responsive-mobile-ui-redesign:<path>`.
- The details modal's dirty-state guard (`beforeDismiss` → `canDeactivate`) must keep working.
- Single spec: `cd packages/app && npx ng test --watch=false --include=<path>`.

## Review Focus

- A torrent with a 200-character name on phone: header shows it truncated on one line; the General tab shows it in full, wrapped.
- A torrent with 5,000 files in deep folders on phone: the file tree scrolls smoothly, names stay readable at depth 6.
- Switching the file tree into edit mode on phone: checkboxes, rename inputs and priority selects all usable; Save/Cancel still work.
- A 1,000-peer torrent on desktop with view `grid`: the peers grid still sorts and filters.
- Footer action disabled states (for example "Show in folder" without a local path) are the same in the dropups, the phone More sheet and today's dropdowns.

---

### Task 1: Footer action bar

**Files:**

- Create (port): `packages/app/src/app/modals/torrent-details/torrent-details-footer.model.ts` + `.spec.ts`
- Modify: `modals/torrent-details/torrent-details.html`, `.ts`, `.scss`, `torrent-details.spec.ts`

**Interfaces:**

- Consumes: `TorrentDetailsActionsService` (already on main), `BbAction`/`BbActionGroup` (part 1), `PlatformService.isPhone`.
- Produces: `buildDetailsFooterGroups(actions, hasLocalPath, singleFile?): DetailsFooterGroup[]` (as on the old branch) and `toDesktopActions(groups, onDelete): BbAction[]` (one `BbAction` per group with `groups: [{ id, actions }]`, plus Delete with `danger: true`) and `toPhoneActions(groups, onDelete): BbAction[]` (Start = `resume`, Stop = `pause`, Delete, and a More action whose `groups` are all groups with their label keys).

- [ ] **Step 1: Port** the model and its spec; add failing tests for `toDesktopActions` (`one action per group plus a danger Delete`, `keeps disabled flags`) and `toPhoneActions` (`Start, Stop, Delete, More in that order`, `More contains every group as a section`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Replace the footer** markup: `<app-bb-action-bar [actions]="footerActions()">` with, on tablet/desktop, `<button barEnd ...>Close</button>` (existing dialog button). On phone no Close (header X). Delete calls the existing delete request. Spec: `desktop footer shows five groups and Delete with Close at the end`, `phone footer shows Start, Stop, Delete, More`, `header X still runs the dirty guard`.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: action bar footer in torrent details`.

### Task 2: Phone header and scrollable tabs

**Files:**

- Modify: `modals/torrent-details/torrent-details.html`, `.scss`, `.ts`, spec (port the phone header and tab strip from the old branch's versions of these files)

- [ ] **Step 1: Write failing tests:** `phone header shows only the name and close`, `desktop header keeps hash, size and added`, `selecting a tab scrolls it into view` (spy on `scrollIntoView`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (tabs: one line, `overflow-x: auto`, hidden scrollbar, `scrollIntoView({ inline: 'nearest', block: 'nearest' })` on select and on open). **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: phone header and scrollable tabs in torrent details`.

### Task 3: Width-adaptive General tab

**Files:**

- Modify (port and review): `modals/torrent-details/general/general.html`, `general.scss`, spec

- [ ] **Step 1:** Port the old branch's container-query rules for `.bb-hero-kpis` (4 / 2x2 / 1 columns), `.bb-hero-top`, `.bb-rows` (label above value when narrow), `.bb-cells` (3 / 2 / 1 columns), wrapping of tile sub-lines and long values; numbers and dates use `white-space: nowrap` on their value spans.
- [ ] **Step 2: Manual check** at 412px, 768px and full desktop width: all four hero tiles fully visible, no horizontal scrollbar, no date split like "2026-1 / 2-05".
- [ ] **Step 3: Run** `npm test`, `npm run lint`. **Commit** `#397: width-adaptive general tab`.

### Task 4: Trackers and Peers lists

**Files:**

- Create (port): `modals/torrent-details/trackers/trackers-list/*`, `modals/torrent-details/peers/peers-list/*` (+ specs)
- Modify: `trackers/trackers.html`, `trackers.ts`, `peers/peers.html`, `peers.ts` (+ specs)

**Interfaces:**

- Consumes: `TorrentListStateService.view()` (already `'cards'` on phone).
- Rule: `view() === 'cards'` → list component, else the existing AG Grid.

- [ ] **Step 1: Port** the list components and specs.
- [ ] **Step 2: Write failing tests** in `trackers.spec.ts` / `peers.spec.ts`: `grid view renders the AG Grid`, `cards view renders the list`.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: trackers and peers follow the list view setting`.

### Task 5: Two-line file tree in narrow space

**Files:**

- Modify: `packages/app/src/app/components/bb-file-tree/bb-file-tree.ts`, `.html`, `.scss`, `.spec.ts`

**Interfaces:**

- Produces on `BbFileTree`: `readonly narrow: Signal<boolean>` (`isNarrow(observeWidth(host), 560)`), `readonly itemSize: Signal<number>` (36 wide; 56 narrow; 72 narrow in edit mode), `readonly indentPx: Signal<number>` (today's indent wide, 12 narrow) exposed to CSS as `--bb-indent`.

- [ ] **Step 1: Write failing tests:** `wide rows are one line with 36px items`, `narrow rows are two lines with 56px items`, `narrow edit mode uses 72px items`, `narrow indent is 12px per level`, `narrow file row shows size, progress and priority on the second line`, `narrow edit row shows checkbox and name input on line one and priority select on line two`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** `cdk-virtual-scroll-viewport [itemSize]="itemSize()"`; row markup gets a `bb-row__line1` / `bb-row__line2` split rendered only when `narrow()` (wide keeps today's single line); header wraps into stats/size line and buttons/filter line when narrow.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check** on phone: Content tab of a multi-folder torrent - names readable, progress and priority visible; edit mode usable. Same tree in add-torrent Files tab.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: two-line file tree rows in narrow space`.
