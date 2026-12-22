# Mobile-first redesign, part 4: Add torrent and the other modals - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the add-torrent modal for narrow screens, replace the torrent-exists modal with an actionable toast, hide platform-only modals on mobile, and sweep every remaining modal on phone.

**Architecture:** Most of the work is inherited from part 1 (modal kinds, popovers, buttons, radios, sections, help icons). This part fixes what is specific to each modal and removes the duplicate-torrent dialog path.

**Tech Stack:** Angular 22, ng-bootstrap, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`, section "4. Add torrent and the other modals". Requires parts 1-3.

## Global Constraints

- New i18n keys in both `us.json` and `hu.json`; remove keys that become unused (in both files).
- Zero lint warnings; `npm test` green after every task. Hyphen, never em dash.
- Commits `#397: <description>`, no Claude attribution.
- Toast rules from CLAUDE.md.
- Single spec: `cd packages/app && npx ng test --watch=false --include=<path>`.

## Review Focus

- Opening the same `.torrent` file twice from the OS: one toast, and "Open Details" opens the existing torrent even if the list is filtered so it is hidden.
- Opening five files where two already exist: three add-torrent drafts proceed in order, two toasts appear, nothing blocks the queue.
- "Delete torrent files when it already exists" enabled: the source file is still deleted when the toast path runs.
- On the mobile platform, the Check for updates flow and Import/Export torrents commands do nothing visible and throw nothing.
- Add-torrent on phone with the keyboard open on the Name field: the field stays visible above the keyboard.

---

### Task 1: Add-torrent narrow details

**Files:**

- Modify: `modals/add-torrent/general/general.html`, `general.ts`, specs; `modals/add-torrent/add-torrent.html`/`.scss`

- [ ] **Step 1: Write failing test** in the general tab spec: `shows size and free space as one text line` (no input elements for them; text like `3.8 GB · 630.27 GB free`, new i18n key for the "free" wording).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (replace the two read-only inputs). **Step 4: Run** → PASS.
- [ ] **Step 5: Manual check** on `start:phone`, every tab: tabs on one scrollable line, footer pinned, segmented Input mode and Layout, Limits segmented with the value field only for Custom, "?" next to labels and popovers on screen, Files tab two-line tree.
- [ ] **Step 6: Run** `npm test`, `npm run lint`. **Commit** `#397: add torrent fits narrow screens`.

### Task 2: Torrent already exists becomes a toast

**Files:**

- Delete: `packages/app/src/app/modals/torrent-exists/*`
- Modify: `services/ui-command-handler.service.ts` (+ spec), `models/command.model.ts`, `app.ts` (+ spec), `services/torrent-add-queue.service.ts` (+ spec), `modals/add-torrent/add-torrent.ts` (+ spec), `packages/shared/src/models/torrent-add-job.model.ts`, i18n files
- Create: `packages/app/src/app/services/duplicate-torrent-notice.service.ts`, `.spec.ts`

**Interfaces:**

- Produces: `DuplicateTorrentNoticeService.show(hash: string | null, name: string): void` - `ToastService` warning, title key `services.duplicate-torrent.title` ("Torrent Already Exists" / Hungarian equivalent), message the quoted name, one `ToastAction` labelled `general.button.open-details` that emits `UI_OPEN_TORRENT_DETAILS { hash }` (no action when `hash` is null).
- Removes: `UI_TORRENT_EXISTS`, `TorrentAddJob.duplicateAs`.

- [ ] **Step 1: Write failing tests:** service `shows a warning toast with the torrent name`, `the action opens the torrent details`, `no action without a hash`; `app.ts` routing `an already present draft shows the notice and consumes the draft`; add queue `a duplicate job shows the notice`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** both former `UI_TORRENT_EXISTS` emitters call the service (name from the draft's torrent name or the job's `displayName`, falling back to the store's torrent name by hash); delete the modal, the command, the handler case, `duplicateAs` and its use in `add-torrent.ts`; remove now-unused i18n keys under `components.modals.torrent-exists`.
- [ ] **Step 4: Run** → PASS; `grep -rn "TORRENT_EXISTS\|torrent-exists\|duplicateAs" packages` returns nothing.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: replace the torrent exists modal with a toast`.

### Task 3: Platform-only modals

**Files:**

- Modify: `services/ui-command-handler.service.ts` (+ spec), `services/update-command-handler.service.ts` (or wherever `UPDATE_CHECK_FOR_UPDATE` and `UI_UPDATE_AVAILABLE` are handled; find with grep) (+ spec)

- [ ] **Step 1: Write failing tests:** `UI_UPDATE_AVAILABLE does nothing without autoUpdate`, `UI_IMPORT_TORRENTS and UI_EXPORT_TORRENTS do nothing without torrentArchive`, `update checks are skipped without autoUpdate`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** with `PlatformService.can(...)` guards. **Step 4: Run** → PASS.
- [ ] **Step 5: Run** `npm test`, `npm run lint`. **Commit** `#397: skip desktop-only modals on mobile`.

### Task 4: Phone sweep of every remaining modal

**Files:** as needed per modal under `packages/app/src/app/modals/`

- [ ] **Step 1:** With `npm run start:phone`, open each modal and check against spec 1.1-1.5 and 1.7: confirm, delete-torrent, rename-torrent, set-path (save and download path), set-torrent-tags, set-torrent-category, tag-editor, category-editor, transfer-limit, share-limit, credential-prompt, server-editor, export-configuration, import-configuration, about. Checks: right kind (confirm centered, others full screen), footer pinned, buttons equal width with icons inside, no horizontal scroll, popovers and dropdowns on screen, no keyboard on open.
- [ ] **Step 2:** Fix each finding in the modal's own template/styles; add a spec only where behaviour changes.
- [ ] **Step 3:** Repeat the pass with `npm run start:desktop` to confirm nothing regressed at full width.
- [ ] **Step 4: Run** `npm test`, `npm run lint`. **Commit** `#397: fit the remaining modals to phone screens`.
