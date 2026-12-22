# Mobile-first redesign, part 1: Foundations - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the shared pieces every later part relies on: platform/form factor/input detection with dev window modes, modal kinds with a correct full-screen layout, floating elements that never overflow, narrow-space form controls, the action bar, bottom sheet and touch directives.

**Architecture:** `PlatformService` is the only place that decides platform, form factor, touch and capabilities. Narrow layouts inside components follow container width (`observeWidth` helper or CSS container queries), never `formFactor`. Modals are opened through one helper that maps a kind to ng-bootstrap options.

**Tech Stack:** Angular 22 (zoneless, signals, standalone), ng-bootstrap, Bootstrap 5, `@angular/cdk`, Vitest via `ng test`, Electron (main process TypeScript, Vitest).

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md` (read sections "Core concepts" and "1. Foundations" before starting).

**Plan series:** 1 Foundations (this) → 2 Main view → 3 Torrent details → 4 Add torrent and modals → 5 Settings. Execute in order on branch `397-mobile-first-redesign`; all five ship in one PR.

## Global Constraints

- Every new i18n key goes into both `packages/app/public/i18n/us.json` and `hu.json`.
- `npm run lint` must report zero warnings; `npm test` must pass at the end of every task.
- Use `-` (hyphen), never an em dash, in code comments, strings and commit messages.
- Commit messages: `#397: <short description>`. No Claude attribution lines of any kind.
- Signals (`signal`, `computed`, `effect`, `input`, `output`, `model`) for new state; no new `BehaviorSubject`.
- Renderer never calls Node or `fetch`; only `window.bitbutler.*`.
- Old-branch files are read with `git show origin/397-responsive-mobile-ui-redesign:<path>` (run `git fetch` first). Never merge or cherry-pick that branch.
- Run a single app spec: `cd packages/app && npx ng test --watch=false --include=<path relative to packages/app>`. Electron specs: `npm test -w @bitbutler/electron -- <file>`.

## Review Focus

- A desktop window resized to 400px wide must not report `formFactor` `phone` (platform `desktop` is always `desktop`).
- Rotating a phone (412x915 to 915x412) must keep `formFactor` `phone`; an 744x1133 tablet must be `tablet` in both orientations.
- A dropdown opened upward from a control near the bottom of a 600px-tall window must stay fully on screen and scroll.
- A radio group with 3 options inside a narrow container switches to segmented and still writes the chosen value to its form control.
- The action bar with 6 actions on phone shows 3 actions plus More, and the hidden actions run from the More sheet.

---

### Task 1: Platform, form factor, touch, capabilities and dev window modes

**Files:**

- Create: `packages/app/src/app/services/platform.service.ts`, `platform.service.spec.ts`
- Create: `packages/app/src/environments/environment.ts`, `environment.mobile.ts` (port from old branch)
- Modify: `packages/app/angular.json` (add the `mobile` build configuration with the environment file replacement, port from old branch), `packages/app/src/test-setup.ts` (stub `window.bitbutler.appPlatform` = `'desktop'` and a `matchMedia` mock if missing)
- Modify: `packages/shared/src/ipc.types.ts` (`export type AppPlatform = 'desktop' | 'mobile'`, `appPlatform: AppPlatform` on `BitButlerAPI`), `packages/shared/src/index.ts`
- Modify: `packages/electron/src/main-window.ts` (`getWindowMode(): 'phone' | 'tablet' | 'desktop'` from `BB_WINDOW_MODE`, ignored when `app.isPackaged`; window size phone 412x915, tablet 1180x820, desktop unchanged), `packages/electron/src/main.ts`, `packages/electron/src/ipc/electron.ts` (sync `electron:get-app-platform` returns `desktop` for desktop mode else `mobile`), `packages/electron/src/preload.ts` (`appPlatform: ipcRenderer.sendSync('electron:get-app-platform')`)
- Create: `scripts/start-mode.cjs` (port as is); Modify root `package.json` scripts `start:phone`, `start:tablet`, `start:desktop` (port; keep main's `version` and `test:hooks`)
- Test: the electron specs for `main-window`, `ipc/electron`, `preload` (port the old branch's additions and adapt)

**Interfaces:**

- Produces (`PlatformService`, `providedIn: 'root'`):
  - `readonly platform: AppPlatform`
  - `readonly formFactor: Signal<'phone' | 'tablet' | 'desktop'>`
  - `readonly isPhone: Signal<boolean>` (`formFactor() === 'phone'`)
  - `readonly isTouch: Signal<boolean>` (live `(pointer: coarse)`)
  - `readonly capabilities: Readonly<Record<Capability, boolean>>`
  - `export type Capability = 'nativeMenu' | 'startup' | 'localFileSystem' | 'autoUpdate' | 'torrentArchive' | 'quit' | 'logsFolder'`
  - `can(capability: Capability): boolean`

- [ ] **Step 1: Write the failing tests** in `platform.service.spec.ts` (mock `window.matchMedia` per test; set `window.bitbutler.appPlatform`):
  - `desktop platform is always desktop form factor even when narrow` - platform `desktop`, phone media query matches → `formFactor()` is `'desktop'`.
  - `mobile platform with shortest side below 600 is phone` - query `(max-width: 599.98px), (max-height: 599.98px)` matches → `'phone'`.
  - `mobile platform with shortest side 600 or more is tablet` → `'tablet'`.
  - `form factor follows media query changes` - fire the query's change listener → value updates.
  - `isTouch follows (pointer: coarse)`.
  - `desktop has every capability`; `mobile lacks startup, localFileSystem, autoUpdate, torrentArchive, logsFolder, nativeMenu and keeps quit` - assert `can()` for each.
  - `unknown appPlatform falls back to the build environment` - `appPlatform` undefined → `environment.appPlatform`.
- [ ] **Step 2: Run** `cd packages/app && npx ng test --watch=false --include=src/app/services/platform.service.spec.ts` → FAIL (file missing).
- [ ] **Step 3: Implement** `PlatformService`. Start from the old branch's `services/platform.service.ts` and `services/viewport.service.ts` (media query signal pattern with cleanup). Drop the old `settingsPath`, `isMobile`/`isDesktop` fields and width-based layout. Add `// TODO(capacitor): quit is false on iOS` where `quit` is set.
- [ ] **Step 4: Run** the spec → PASS.
- [ ] **Step 5: Electron side.** Port `getWindowMode` and the sync IPC handler; write/port the specs: `getWindowMode returns desktop when packaged`, `returns phone for BB_WINDOW_MODE=phone in dev`, `electron:get-app-platform returns mobile for phone and tablet`. Run `npm test -w @bitbutler/electron` → PASS.
- [ ] **Step 6: Verify dev modes manually:** `npm run start:phone` opens a narrow window; in DevTools `window.bitbutler.appPlatform` is `'mobile'`. `npm start` reports `'desktop'`.
- [ ] **Step 7: Run** `npm test` and `npm run lint` → PASS, 0 warnings.
- [ ] **Step 8: Commit** `#397: add platform service and dev window modes`.

### Task 2: Container width helper

**Files:**

- Create: `packages/app/src/app/utils/observe-width.ts`, `observe-width.spec.ts`

**Interfaces:**

- Produces: `observeWidth(target: ElementRef<HTMLElement> | HTMLElement): Signal<number>` - must be called in an injection context; disconnects its `ResizeObserver` on `DestroyRef.onDestroy`; initial value is `target.getBoundingClientRect().width`.
- Produces: `isNarrow(width: Signal<number>, threshold: number): Signal<boolean>` (`width() > 0 && width() < threshold`).

- [ ] **Step 1: Write failing tests** with a fake `ResizeObserver` class on `globalThis`: `reports the initial width`, `updates when the observer fires`, `disconnects on destroy`, `isNarrow is false for width 0 (not laid out yet)`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `#397: add container width helper`.

### Task 3: Modal kinds and the full-screen layout

**Files:**

- Create: `packages/app/src/app/services/modal-launcher.service.ts`, `modal-launcher.service.spec.ts`
- Modify: every `modalService.open(` / `NgbModal.open(` call in `packages/app/src/app` (find with `grep -rn "\.open(" packages/app/src/app --include=*.ts | grep -v spec`), notably `services/ui-command-handler.service.ts`, `services/confirm.service.ts`, `services/credential-prompt.service.ts`, `pages/login/login.ts`, `modals/manage-*/manage-*.ts`
- Modify: `packages/app/src/styles.scss` (full-screen modal layout)

**Interfaces:**

- Produces: `export type ModalKind = 'confirm' | 'form' | 'page'`
- Produces: `ModalLauncherService.open<T>(component: Type<T>, options: ModalLaunchOptions): NgbModalRef` where `ModalLaunchOptions = { kind: ModalKind; size?: 'sm' | 'md' | 'lg' | 'xl' } & Omit<NgbModalOptions, 'size' | 'fullscreen'>`
- Produces: `ModalLauncherService.optionsFor(options: ModalLaunchOptions): NgbModalOptions` (pure mapping, used by tests)

Mapping (spec 1.1): default desktop size `confirm` → `md`, `form` → `lg`, `page` → `xl`; `size` overrides it. `fullscreen` is `true` when `PlatformService.isPhone()` and kind is `form` or `page`, otherwise `false`. `confirm` is always `centered: true`. Keep each call's existing extra options (`beforeDismiss`, `backdrop`, `keyboard`, `centered`).

- [ ] **Step 1: Write failing tests:** `confirm is md and centered on every form factor`, `form is lg and not fullscreen on desktop`, `form is fullscreen on phone`, `page is xl and fullscreen on phone`, `size overrides the default desktop size`, `extra options pass through`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Replace the call sites.** Kinds per the spec table: confirm: `Confirm`, `DeleteTorrent`; page: `TorrentDetails`, `AddTorrent`, `ImportTorrents`, `ExportTorrents`, `UpdateAvailable`; form: everything else (including `About`, `ManageServers/Tags/Categories` for now, editors, limits, set-path, tags, category, rename, credential prompt, configuration import/export). `AppLoader` keeps `{ size: 'sm', centered: true }` via `kind: 'confirm', size: 'sm'`. Update the affected specs that assert `open` arguments.
- [ ] **Step 6: Full-screen layout** in `styles.scss`: under `.modal-fullscreen` make `.modal-content` `display: flex; flex-direction: column; height: 100%`, `.modal-header` one line with the title truncated (`min-width: 0`, ellipsis), `.modal-body` `flex: 1 1 auto; overflow-y: auto; min-height: 0`, `.modal-footer` `flex-shrink: 0; padding-bottom: calc(<existing padding> + env(safe-area-inset-bottom))`.
- [ ] **Step 7: Manual check** with `npm run start:phone`: open torrent details on a torrent with no peers (Peers tab) - footer sits at the bottom of the screen; add-torrent Files tab - same.
- [ ] **Step 8: Run** `npm test`, `npm run lint` → PASS. **Commit** `#397: open modals by kind with a pinned full-screen layout`.

### Task 4: Floating elements never overflow

**Files:**

- Create: `packages/app/src/app/utils/dropdown-popper.ts`, `dropdown-popper.spec.ts`
- Modify: `packages/app/src/styles.scss` (`.bb-toolbar-dropdown`), `components/bb-popover/bb-popover.ts` / `.scss`, every `ngbDropdown` host in `pages/login/login.html`, `pages/main/button-bar/button-bar.html`, `modals/torrent-details/torrent-details.html` (bind `[popperOptions]`)

**Interfaces:**

- Produces: `fitToViewport(options: Partial<Options>): Partial<Options>` - a Popper options transformer for `ngbDropdown [popperOptions]` that adds a modifier which sets the menu's `max-height` to the available space on its placement side minus 8px (use Popper's `detectOverflow` in a `main` phase modifier, `requires: ['flip']`), and `overflow-y: auto`.

- [ ] **Step 1: Write failing tests** for `fitToViewport`: `adds a modifier named bbFitToViewport`, `keeps modifiers passed in`, and for the modifier's `fn` with a fake state: `sets max-height to the space above for top placements` (overflow.top = -100, popper height 500 → 392px), `sets max-height to the space below for bottom placements`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Apply** `[popperOptions]="fitToViewport"` to every `ngbDropdown` listed above; add `overflow-y: auto` to `.bb-toolbar-dropdown` as a fallback with `max-height: calc(100dvh - 16px)`.
- [ ] **Step 6: Popovers.** `bb-popover`: default `placement` becomes `'auto'` fallback list `['right', 'top', 'bottom', 'left']` when the given placement does not fit (ng-bootstrap accepts an array); add `popoverClass` styling `max-width: min(420px, calc(100vw - 16px))`. Test in `bb-popover.spec.ts`: `passes a placement array ending with the opposite sides`.
- [ ] **Step 7: ng-select dropdown panels:** global style `.ng-dropdown-panel .ng-dropdown-panel-items { max-height: min(240px, 40dvh) }`.
- [ ] **Step 8: Manual check:** login page in a 600px-tall window - theme family menu scrolls inside the window; add-torrent on phone - every "?" popover is fully visible.
- [ ] **Step 9: Run** `npm test`, `npm run lint`. **Commit** `#397: keep dropdowns and popovers inside the viewport`.

### Task 5: Narrow dialog buttons and flat sections

**Files:**

- Modify: `packages/app/src/styles.scss` (modal footer), `components/bb-btn-content/*.scss`, `components/bb-section-card/bb-section-card.*`

- [ ] **Step 1: Footer rule:** when the footer is narrower than about 480px (container query on `.modal-footer`, `container-type: inline-size`), dialog buttons (`.bb-footer-btn`, `.btn-split`) get `flex: 1 1 0` and the icon segment stays inside the button (`bb-btn-content` keeps text and icon in one flex row, icon pinned to the configured end, `justify-content: space-between`).
- [ ] **Step 2: Flat section:** `app-bb-section-card` becomes a container (`container-type: inline-size` on its host's parent wrapper or host) and below about 480px drops its border, background and horizontal padding; the title stays.
- [ ] **Step 3: Manual check** on `start:phone`: add-torrent footer shows `[ Add + ] [ Cancel × ]` equal width; the X is inside Cancel; sections on the General tab are flat and fields are wider.
- [ ] **Step 4: Run** `npm test`, `npm run lint`. **Commit** `#397: fit dialog buttons and sections to narrow screens`.

### Task 6: Radio groups in narrow space

**Files:**

- Modify: `packages/app/src/app/components/form-controls/bb-radio-group/bb-radio-group.ts`, `.html`, `.scss`, `bb-radio.ts`/`.html`/`.scss`, `bb-radio-group.spec.ts`

**Interfaces:**

- Produces: input `narrow = input<'auto' | 'segmented' | 'list'>('auto')` on `BbRadioGroup`
- Produces: `readonly narrowMode: Signal<'none' | 'segmented' | 'list'>` - `'none'` unless `appearance()` is `'cards'` and the host is narrower than 480px (`observeWidth` + `isNarrow`); then `narrow()` if not `'auto'`, else `'segmented'` for 3 or fewer radios, `'list'` for 4 or more.
- Host class `bb-radio-group--segmented` / `bb-radio-group--compact` per mode.

- [ ] **Step 1: Write failing tests** (extend the spec's host; stub `observeWidth` width via the fake `ResizeObserver` from Task 2):
  - `stays cards when wide`
  - `cards with 3 options become segmented when narrow` (class present, still `role=radiogroup`)
  - `cards with 4 options become a compact list when narrow`
  - `narrow="list" forces the list for 3 options`
  - `segmented shows only the selected option's sub-text below the control`
  - `segmented still writes the chosen value to the form control` (click the second segment → `control.value` is `'normal'`)
  - `list and tiles appearances never change`
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (segmented: radios rendered as equal-width segments in one row, labels only, the checked radio's `sub` rendered once under the row; compact: list rows without card frame, `sub` only under the checked row). **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check** on `start:phone`: add-torrent Input mode is segmented; Limits tab "No limit | Custom" segmented with the value field under it; app settings double-click behaviour (4 options) is a compact list.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: segmented and compact radio groups in narrow space`.

### Task 7: Help icons next to labels

**Files:**

- Modify: every template where a `bb-popover` sits in its own column to the right of a field. Find them with `grep -rln "bb-popover" packages/app/src/app --include=*.html` and check each; known: `modals/add-torrent/general/general.html`, `options/options.html`, `limits/limits.html`, plus settings panes.

- [ ] **Step 1:** Move each such `bb-popover` into the field's label line (as `modals/add-torrent/options/options.html` already does for the switches); for floating-label inputs (`form-floating`) put the label text and the popover in one wrapper above or inside the label - whichever keeps the input full width. Delete the now-empty column wrappers.
- [ ] **Step 2:** Update specs that query the old structure.
- [ ] **Step 3: Manual check** on `start:phone` and desktop: no right-hand help column remains; every "?" still opens its popover.
- [ ] **Step 4: Run** `npm test`, `npm run lint`. **Commit** `#397: put help popovers next to their labels`.

### Task 8: Bottom sheet, long press, touch context menu, touch autofocus

**Files:**

- Create (port as is, then adapt imports): `components/bb-bottom-sheet/*`, `directives/long-press.ts`, `directives/touch-context-menu.ts` and their `.spec.ts` from the old branch
- Modify: `directives/autofocus.ts`, `autofocus.spec.ts`

**Interfaces:**

- Produces: `app-bb-bottom-sheet` (inputs/outputs as on the old branch; read its `.ts`), `bbLongPress` directive (`(bbLongPress)` output, `bbLongPressEnabled` input, 500 ms, 10 px tolerance, swallows the next click), `bbTouchContextMenu` directive.

- [ ] **Step 1:** Port the files and their specs; replace any `ViewportService` use with `PlatformService`. Bottom sheet: `max-height: calc(100dvh - 32px)`, content scrolls, padding includes `env(safe-area-inset-bottom)`.
- [ ] **Step 2:** Run the ported specs → PASS.
- [ ] **Step 3: Autofocus test first:** `does not focus when the platform reports touch` (stub `PlatformService.isTouch` true) → FAIL; implement the check in `AutofocusDirective`; → PASS.
- [ ] **Step 4: Run** `npm test`, `npm run lint`. **Commit** `#397: add bottom sheet and touch directives, skip autofocus on touch`.

### Task 9: Action bar

**Files:**

- Create: `packages/app/src/app/components/bb-action-bar/bb-action-bar.ts`, `.html`, `.scss`, `.spec.ts`, `bb-action-bar.model.ts`
- Reference: old branch `pages/main/phone/phone-action-bar/*` for markup and styles

**Interfaces:**

- Produces (`bb-action-bar.model.ts`):
  ```ts
  export interface BbAction {
    id: string;
    labelKey: string;
    icon: IconDefinition;
    disabled?: boolean;
    danger?: boolean;
    run?: () => void;
    groups?: BbActionGroup[]; // opens a submenu instead of running
  }
  export interface BbActionGroup {
    id: string;
    labelKey?: string;
    actions: BbAction[];
  }
  ```
- Produces: `app-bb-action-bar` with `actions = input.required<BbAction[]>()`, `maxVisible = input<number | null>(null)` (null: 4 when `PlatformService.isPhone()`, otherwise unlimited), content projection `<ng-content select="[barEnd]" />` at the right end.
- Overflow: when `actions().length > limit`, show `limit - 1` actions plus a **More** action (`faEllipsis`, key `general.button.more`, new i18n key if missing) whose submenu lists the rest. Submenus (More or an action with `groups`) open in `app-bb-bottom-sheet` on phone and in an `ngbDropdown` dropup (with `fitToViewport`) otherwise.

- [ ] **Step 1: Write failing tests:**
  - `renders icon above label for each action`
  - `runs the action on click and not when disabled`
  - `marks danger actions` (class `bb-action--danger`)
  - `shows all actions when there is no limit`
  - `on phone with 6 actions shows 3 actions plus More`
  - `More lists the hidden actions and runs them`
  - `an action with groups opens a submenu with group headers`
  - `projects barEnd content at the end`
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: add action bar component`.

### Task 10: Login quick settings

**Files:**

- Create: `packages/app/src/app/components/bb-quick-setting/bb-quick-setting.ts`, `.html`, `.scss`, `.spec.ts`
- Modify: `pages/login/login.html`, `login.ts`, `login.scss`, `login.spec.ts`

**Interfaces:**

- Produces: `app-bb-quick-setting` with `icon = input.required<IconDefinition>()`, `tooltipKey = input.required<string>()`, `options = input.required<{ value: string; labelKey?: string; label?: string; iconSrc?: string }[]>()`, `value = model<string>()`. Renders the `ngbDropdown` (`container="body"`, `placement="top-end"`, `[popperOptions]="fitToViewport"`, class `bb-toolbar-dropdown`) used three times in `login.html` today.

- [ ] **Step 1: Write failing tests:** `lists the options`, `marks the current value active`, `emits the chosen value`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** and replace the three dropdowns (language, theme family, mode) in `login.html`. Keep today's behaviour and translations. **Step 4: Run** the login and component specs → PASS.
- [ ] **Step 5: Manual check:** the theme family list scrolls in a short window.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: share one quick setting dropdown on the login page`.
