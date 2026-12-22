# Mobile-first redesign, part 5: Settings - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One merged, instant-save settings page with master-detail layout, containing app settings, qBittorrent preferences, the server/tag/category managers (as lists) and the former native-menu actions.

**Architecture:** A reusable `createAutoSave` helper turns each pane's reactive form into instant save with revert on failure, replacing `PaneStateService` dirty tracking. The two settings page configs merge into one config with capability-gated panes and action entries. Each manager splits into a content component (list, search, action bar) and a thin modal wrapper used by the login page.

**Tech Stack:** Angular 22 signals and reactive forms, ng-bootstrap, `@angular/cdk/scrolling`, Electron menu (main process), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`, section "5. Settings". Requires parts 1-4.

## Global Constraints

- New i18n keys in both `us.json` and `hu.json`; remove keys that become unused in both.
- Zero lint warnings; `npm test` green after every task. Hyphen, never em dash.
- Commits `#397: <description>`, no Claude attribution.
- No success toasts for saves; failure toast title "Failed to Save Setting" (new key), message the raw error.
- Settings are reachable only when logged in.
- Single spec: `cd packages/app && npx ng test --watch=false --include=<path>`.

## Review Focus

- Typing "1500" into a qBittorrent number field sends one request on blur, not four on each keystroke.
- The server rejects a preference: the control shows the previous value again and one error toast appears; the next valid change saves normally.
- An invalid value (empty required field, out-of-range number) is never sent; leaving the pane keeps the last saved value.
- Two quick changes in a row (toggle A then toggle B before A's request returns) both end up saved, in order.
- Importing a configuration exported on desktop into the mobile platform skips Startup and Path mappings settings without an error.

---

### Task 1: Instant-save helper

**Files:**

- Create: `packages/app/src/app/utils/auto-save.ts`, `auto-save.spec.ts`

**Interfaces:**

- Produces:
  ```ts
  export interface AutoSaveOptions<TForm extends AbstractControl, TPayload extends object> {
    form: TForm;
    toPayload: (raw: ReturnType<TForm['getRawValue']>) => TPayload;
    save: (changed: Partial<TPayload>) => Promise<void>;
    onError: (error: unknown) => void;
  }
  export interface AutoSave {
    readonly saving: Signal<boolean>;
    reset(): void;
  } // reset re-reads the form as the saved baseline
  export function createAutoSave<TForm extends AbstractControl, TPayload extends object>(
    o: AutoSaveOptions<TForm, TPayload>,
  ): AutoSave;
  ```
- Behaviour: must be called in an injection context (unsubscribes on destroy). On `form.valueChanges`: skip when `form.invalid`; compute `toPayload(form.getRawValue())`, diff against the baseline by key (deep-equal for arrays/objects), send only changed keys; saves run one at a time in order (queue); on success the baseline takes the sent keys; on failure `form.patchValue(<values that produce the baseline>, { emitEvent: false })` - implement by keeping the last saved raw form value alongside the baseline - and call `onError`.
- Text and number inputs commit on blur: panes create those controls with `{ updateOn: 'blur' }` and blur the input on Enter (`(keydown.enter)="$any($event.target).blur()"`).

- [ ] **Step 1: Write failing tests:** `sends only the changed keys`, `does not send while invalid`, `queues saves in order`, `reverts the form and calls onError on failure`, `continues saving after a failure`, `reset makes the current value the baseline`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `#397: add instant save helper for settings forms`.

### Task 2: Instant save in the app settings panes

**Files:**

- Modify: `pages/settings/general-settings-form.service.ts`, `server-settings-form.service.ts`, `pages/settings/status-bar/status-bar.ts`, `pages/settings/torrent-list-grid/torrent-list-grid.ts`, `pages/settings/path-mappings/*`, and their templates/specs

- [ ] **Step 1: Write failing tests** per pane/service: `changing a switch saves immediately`, `a text field saves on blur`, `a failed save reverts and shows the error toast`, `no success toast is shown`; status bar `reordering saves on drop`; path mappings `adding, editing and removing a mapping each save`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `createAutoSave` (save functions call the existing settings services' save methods; `onError` shows the failure toast). Remove `registerSave`, `markDirty`, `registerPaneActions` discard wiring and dirty computations from these files. Keep "restore defaults" as a method each pane exposes (used in Task 4).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: instant save in app settings`.

### Task 3: Instant save in the qBittorrent panes

**Files:**

- Modify: `pages/qb-settings/bandwidth/*`, `storage/*`, `queue-limits/*`, `seeding-ratios/*`, `qb-settings-state.service.ts` and specs

- [ ] **Step 1: Write failing tests** per pane: `changing a field sends only that preference via setPreferences`, `a failed request reverts the field and shows the error toast`, `number fields save on blur`, `the scheduler sub-fields stay disabled while the scheduler is off and are not sent`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `createAutoSave`; `toPayload` is each pane's current `save()` mapping (for example bandwidth: `dl_limit: toBytes(...)` etc.); `save` calls `qbService.app.setPreferences(serverId, changed)` and then updates `QbSettingsStateService.preferences` with the sent keys. Remove dirty and save wiring.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: instant save in qBittorrent settings`.

### Task 4: Merged settings page and master-detail shell

**Files:**

- Modify: `pages/settings-shell/settings-shell.model.ts`, `settings-shell.ts`, `.html`, `.scss`, spec; `pages/settings/settings-page.config.ts`, `settings-page.ts`, `.html`, spec; `app.routes.ts`; `models/command.model.ts` and `services/ui-command-handler.service.ts` (`UI_OPEN_SETTINGS`/`UI_OPEN_QB_SETTINGS` pane ids)
- Delete: `pages/qb-settings/qb-settings-page.*`, `qb-settings-page.config.ts` (move its pane defs into the merged config; keep the pane components and `QbSettingsStateService`), `pages/settings-shell/pane-state.service.*`, `section-changed.ts`, `guards/unsaved-changes.guard.*` if nothing else uses it

**Interfaces:**

- Produces in `settings-shell.model.ts`:
  ```ts
  export interface SettingsPaneDef {
    kind: 'pane';
    id: string;
    labelKey: string;
    descriptionKey: string;
    icon: IconDefinition;
    storage: 'device' | 'server'; // "Stored on this device" / "Stored on <server name>"
    requires?: Capability; // hidden when PlatformService.can() is false
    hideOnPhone?: boolean; // Status bar
    hasDefaults?: boolean; // Restore defaults button at the bottom
    loadComponent: () => Promise<Type<unknown>>;
  }
  export interface SettingsActionDef {
    kind: 'action';
    id: string;
    labelKey: string;
    icon: IconDefinition;
    requires?: Capability;
    danger?: boolean;
    command: Command; // emitted on the command bus
  }
  export type SettingsEntry = SettingsPaneDef | SettingsActionDef;
  export interface SettingsNavGroup {
    labelKey: string;
    labelParams?: () => Record<string, string>;
    entries: SettingsEntry[];
  }
  export interface SettingsPageConfig {
    basePath: '/pages/settings';
    titleKey: string;
    groups: SettingsNavGroup[];
  }
  ```
- Groups (spec 5.4): Application (general, appearance, startup `requires: 'startup'`, notifications, torrent-list, status-bar `hideOnPhone`), Servers (servers - Task 6), Current server with `labelParams` server name (polling, path-mappings `requires: 'localFileSystem'`, bandwidth, storage, queue-limits, seeding-ratios, tags, categories - Tasks 6-7), Data (actions: import/export torrents `requires: 'torrentArchive'`, import/export configuration), Help (about pane; actions check for updates `requires: 'autoUpdate'`, open logs folder `requires: 'logsFolder'`), Session (actions disconnect, quit `requires: 'quit'`, `danger`). Pane ids keep today's ids; the Torrent list pane id becomes `torrent-list` (old `torrent-list-grid` redirects).
- Routes: `pages/settings/:pane` only; `pages/qb-settings` and `pages/qb-settings/:pane` redirect to `pages/settings/bandwidth` and `pages/settings/:pane`; no `canDeactivate`.

Shell behaviour: wide (shell wider than about 900px) two columns, menu left, pane right. Narrow: `pages/settings` without a pane, or the back button from a pane, shows the menu; a pane shows full screen. Route `pages/settings` (no pane) on wide goes to `general`. Pinned pane header: back button and title only. Under it, scrolling with the content: description, then the storage line. Restore defaults at the bottom of panes with `hasDefaults`, asking via `ConfirmService` first. No page footer (no logo, version, Save, Close, footer note). Every pane stays mounted, `:pane` picks the visible one.

- [ ] **Step 1: Write failing tests** for the shell and config: `wide shows menu and pane side by side`, `narrow shows the menu when no pane is selected`, `narrow shows only the pane with a back button`, `back from a pane on narrow shows the menu`, `entries without their capability are hidden`, `status bar is hidden on phone`, `an action entry emits its command`, `pane header shows only back and title`, `storage line says device or server name`, `restore defaults asks for confirmation then restores`, `qb-settings routes redirect`, `no footer is rendered`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check** on `start:desktop` (wide and narrow window) and `start:phone`.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: one merged instant-save settings page`.

### Task 5: About pane, torrent list pane, native menu navigation, configuration import

**Files:**

- Create: `pages/settings/about-pane/*` (reuses `components/about` content; logo, version, links)
- Modify: `pages/settings/torrent-list-grid/*` (rename label to "Torrent list"; grid-only options shown only when view is `grid` and not on phone), `services/menu-bar-command-handler.service.ts` (+ spec), `packages/electron/src/menu.ts` (+ spec), `services/configuration.service.ts` (or the import path found by grepping `UI_IMPORT_CONFIGURATION`) (+ spec), i18n files

- [ ] **Step 1: Write failing tests:** about pane `shows the logo and version`; torrent list pane `hides column, pagination and animate options in cards view`, `hides grid-only options on phone`; menu handler `settings.app navigates to /pages/settings/general`, `settings.qb navigates to /pages/settings/bandwidth`, `manage tags navigates to /pages/settings/tags`, same for categories and servers; configuration import `skips settings whose capability is missing`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (the grid-only option list is the builder's call: columns, pagination, animate rows, pinned rows, inline-edit double click option). **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: about pane, torrent list pane and menu navigation into settings`.

### Task 6: Servers manager as content component and list

**Files:**

- Create: `packages/app/src/app/components/managers/servers-manager/servers-manager.ts`, `.html`, `.scss`, `.spec.ts`; `components/managers/manager-list/manager-list.*` (shared list: virtual scroll, search field, mouse and touch selection like the cards view, `itemTemplate` input)
- Modify: `modals/manage-servers/manage-servers.ts`, `.html`, spec (becomes the thin wrapper); `pages/login/login.ts` (keeps opening the wrapper); `services/ui-command-handler.service.ts` (`UI_MANAGE_SERVERS` navigates to `/pages/settings/servers` when logged in, otherwise opens the wrapper)
- Delete: `services/manage-servers-grid.settings.service.*` and its stored settings key usage

**Interfaces:**

- Produces: `app-manager-list<T>` with `items = input.required<T[]>()`, `trackBy = input.required<(item: T) => string>()`, `filterText = model('')`, `filterFn = input.required<(item: T, text: string) => boolean>()`, `selected = model<T[]>([])`, outputs `edit: OutputEmitterRef<T>` (double click or touch tap), `contextMenu: OutputEmitterRef<{ items: T[]; event: MouseEvent }>`; projects an `ng-template` for the row.
- Produces: `app-servers-manager` (no `NgbActiveModal`), with its own `bb-action-bar`: New, Edit, Connect, Delete, Import; on phone without selection only New and Import, with selection Edit, Connect, Delete. Exposes `<ng-content select="[barEnd]">` passthrough to the action bar.
- The wrapper `ManageServers` renders header (title, X), `<app-servers-manager>` and projects a Close button into `barEnd`.

- [ ] **Step 1: Write failing tests:** manager list `filters by text`, `click selects, ctrl toggles, shift selects a range`, `double click emits edit`, `touch tap emits edit and long press selects`; servers manager `lists name and URL sorted by name`, `New opens the server editor`, `Connect emits UI_SERVER_SWITCH`, `Delete asks for confirmation`, `phone shows New and Import without selection`; wrapper `projects Close into the action bar`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (move logic out of `manage-servers.ts` into the content component; keep its existing commands and editor calls). **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: servers manager as a list usable in settings and on login`.

### Task 7: Tags and categories managers

**Files:**

- Create: `components/managers/tags-manager/*`, `components/managers/categories-manager/*` (+ specs)
- Delete: `modals/manage-tags/*`, `modals/manage-categories/*` (no login usage), `services/manage-tags-grid.settings.service.*`, `services/manage-categories-grid.settings.service.*`
- Modify: `services/ui-command-handler.service.ts` (`UI_MANAGE_TAGS` / `UI_MANAGE_CATEGORIES` navigate to the panes), the sidebar group "Manage" links in `pages/main/status/*`, settings config entries `tags`, `categories` (`storage: 'server'`)

**Interfaces:**

- Consumes: `app-manager-list` (Task 6).
- Tags action bar: New, Delete. Categories: New, Edit, Delete. Rows: tag name and usage count; category name, save path, usage count (one line wide, two lines narrow).

- [ ] **Step 1: Write failing tests:** `tags manager lists tags with usage`, `New opens the tag editor`, `Delete asks for confirmation and emits the delete`; categories `lists name, path and usage`, `Edit opens the category editor`; command handler `UI_MANAGE_TAGS navigates to the tags pane`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (port logic from the two modals). **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: tags and categories managers as settings panes`.

### Task 8: Whole-branch verification

- [ ] **Step 1:** `npm test`, `npm run lint`, `npm run build:ui` all pass.
- [ ] **Step 2:** Manual matrix from the spec's Testing section: `start:phone`, `start:tablet` (landscape and portrait), `start:desktop` full width and narrow, for main view, details (all tabs), add torrent, every settings pane and action, managers, login.
- [ ] **Step 3:** Request the whole-branch review (CLAUDE.md: one review after all plans). Fix findings, commit each fix as `#397: <description>`.
- [ ] **Step 4:** Do not remove `docs/` and do not open the PR until the owner says so; then the docs removal is its own commit `#397: removed spec and plan`.
