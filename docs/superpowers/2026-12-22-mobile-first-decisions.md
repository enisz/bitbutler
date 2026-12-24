# Mobile-first redesign (#397): decisions and open items

Branch: `397-mobile-first-redesign`. Plans: `docs/superpowers/plans/2026-12-22-mobile-first-{1..5}-*.md`.
Spec: `docs/superpowers/specs/2026-12-22-mobile-first-redesign-design.md`.
Like the specs and plans, this file must not reach `main`.

## Rulings

Format: decision - reason - cost if wrong.

### Plan 1-foundations

- **all:** one final whole-branch review after all five plans, not one per plan - CLAUDE.md and plan 5 Task 8 say so - a defect from plan 1 is found later than it could be.
- **all:** the plans' manual GUI checks are batched into one headless (xvfb) pass at plan 5 Task 8 - no display in this session - a visual bug is found later than it could be.
- **Task 4:** plan's example 'overflow.top = -100, height 500 -> 392' has Popper's sign backwards (positive overflow = overflowing) - test uses overflow +100 -> 392, per Popper's detectOverflow contract - if wrong, menus get too tall.
- **Task 5:** add-torrent Add button drops the one-off .bb-footer-btn style and becomes a .btn-split like every other dialog button - spec 1.3 wants the icon segment inside equal-width buttons - desktop Add button looks slightly different.
- **Task 5:** section card goes flat through observeWidth + host class, not a CSS container query - a container query cannot restyle the container's own border - one extra ResizeObserver per card.
- **Task 9:** test and component were written in one step, so the RED run was skipped - slip, not a choice - a test that cannot fail would go unnoticed (final review to check).

### Plan 2-main-view

- **Task 1:** instead of a grid effect for list-sort changes, setSort also writes the sort into the stored grid columnState (the grid already re-applies settings) and every writer goes through a queued update() - the grid is destroyed in cards view so an effect would miss it, and two unqueued read-modify-writes would lose one - a column-state reapply happens on each card sort.
- **Task 3:** selectionMode/selectAll/clearSelection live on TorrentListStateService (card list delegates), and cards clear the selection when destroyed - header and action bar are siblings of the card list - cost if wrong: a view switch loses a selection the user wanted
- **Task 3:** More opens its own bottom sheet with submenus flattened into headed sections - the entries are built async from the context menu, which bb-action-bar's static groups do not fit - cost if wrong: tablet users get a sheet instead of a dropup
- **Task 5:** picker switches on the radio's click event, so arrow keys in the list also switch at once - radio semantics, and a click on the active server must close - cost if wrong: keyboard users switch while browsing
- **Task 6:** move buttons on placed status bar widgets show on touch only and point left/right (the bar is horizontal) - desktop keeps drag unchanged - cost if wrong: mouse users have no non-drag alternative

### Plan 3-torrent-details

- **Task 1:** footer group buttons use per-group icons instead of the chevron, and BbAction gained titleKey so the disabled open-destination item keeps its explanation - an icon-over-label bar needs meaningful icons - cost if wrong: desktop footer looks different from before
- **Task 2:** RED run skipped for this task, for task 1 of this plan and for plan 2 tasks 5 and 7 (tests written first but not run before the implementation) - slip - cost if wrong: a test there may pass without the feature; final review to check

### Plan 4-add-torrent-and-modals

- **Task 2:** new TorrentAddJobPayload.deleteOriginalOnDuplicate flag, set only by single-file adds; the delete-on-duplicate cleanup moved from the removed modal into DuplicateTorrentNoticeService - the spec wants the setting unchanged and folder batches never deleted sources - a wrong flag would delete user .torrent files, or leave them behind
- **Task 2:** the toast no longer auto-selects and scrolls to the existing torrent (the modal did); Open Details replaces it, per spec 4.2 - UI_SCROLL_TO_TORRENT now has no emitter - users lose the auto-selection
- **Task 4:** the phone sweep was done as a template/code review; its visual pass (phone and desktop) joins the headless pass at plan 5 task 8 - no display in the session - layout defects are found later, or not at all if that pass cannot run.

### Plan 5-settings

- **Task 2:** path mapping rows without a local path are not saved - a row is meaningless until it maps to something, and instant save would otherwise store half-filled rows - a remote path typed without a local one is lost on leaving the pane
- **Task 2:** SavePathSelect marks itself touched on blur (not per keystroke) while the user types in typeahead mode - so updateOn blur controls save once - invalid styling on other typeahead fields appears on blur instead of while typing
- **Task 2:** status bar and torrent list grid use the same createAutoSave helper (status bar through a mirror FormControl, grid reorder through the columns control) - one queue and one revert path - none found
- **Task 3:** TransferLimit marks itself touched on blur, Enter or mode change instead of on every keystroke - so typing 1500 sends one request - touched/invalid styling in modals using it appears later
- **Task 3:** queue and seeding number fields reject empty and below -1 (qBittorrent's unlimited) and save_path/temp_path reject empty; (superseded in the final review: only the invalid field, and a toggle that depends on it, are held back) - spec says invalid values are not sent
- **Task 4:** Added command UI_PICK_CONFIGURATION_IMPORT (file picker then import) and UI_OPEN_LOGS_FOLDER with a new electron:open-logs-folder IPC - the renderer had no way to do either from a menu entry - cost if wrong: two extra commands/one IPC to rename or drop
- **Task 4:** UI_OPEN_SETTINGS without a pane goes to /pages/settings (menu on a narrow window, General on a wide one) instead of /general - a phone should open the menu - cost if wrong: one extra tap or a different landing pane
- **Task 4:** The four qBittorrent panes are built only after preferences load, with spinner/retry inside the pane; preferences reload when the current server changes - other panes stay usable offline - cost if wrong: per-pane loading UI instead of a page-level one
- **Task 4:** Removed the unused BbTooltip import on the login page left by plan 1 (production build warning) - cost if wrong: none
- **Task 5:** Capability filtering of configuration import is in the electron main process (configuration-apply drops GeneralSettingsService.startup and ServerSettingsService.pathMappings when not desktop), not in the renderer service - the main process is what writes the rows - cost if wrong: a future non-Electron mobile build needs the same filter in its own importer
- **Task 5:** menu.ts unchanged and UI*MANAGE*\* navigation tests moved to Tasks 6/7 - the native menu only sends actions and the panes do not exist yet; settings.app/qb now pass pane general/bandwidth; the About dialog stays for the menu/login and settings got an About pane (storage 'none') - cost if wrong: small
- **Task 5:** Grid-only options hidden in cards view/on phone are columns, pagination, animate rows and inline-edit double click; compact rows and pause-polling stay - cost if wrong: an option shown or hidden in the wrong view
- **Task 6:** Touch devices get a Set default / Unset default action in the servers action bar (beyond the listed actions) - the grid's Default checkbox is gone, the server editor has no such field and touch has no context menu - cost if wrong: one extra bar button to remove
- **Task 6:** The server in use is selectable (as any row) but Edit/Connect/Delete are disabled or skip it, instead of being non-selectable as in the grid; a right click selects the row it hits (cards behaviour), so context-menu actions act on the selection - cost if wrong: restore the grid's non-selectable/independent-row behaviour
- **Task 6:** Connect now emits UI_SERVER_SWITCH (the brief's test) and drops the manager's own login code; the switch handler leaves the settings page first - cost if wrong: connecting from settings returns to the torrent list instead of staying
- **Task 6:** Server picker emits UI_MANAGE_SERVERS one tick after closing, because navigation is ignored while a modal is open; on /login the command opens the dialog, elsewhere it opens the Servers pane - cost if wrong: small
- **Task 7:** Touch devices get a 'Clear' (remove from torrents) action in the tags/categories bar when the selection is in use - it only lived in the right-click menu - cost if wrong: one extra bar button to remove or relabel
- **Task 7:** Tags/Categories panes are built only after the server preferences load (requiresPreferences), so an offline server shows the retry box; tapping a tag selects it (nothing to edit) - cost if wrong: panes unavailable if the preferences call alone fails
- **Task 8:** Fixed: app-main was inline, so ResizeObserver never fired and the sidebar drawer (plan 2) never followed a resize; display:block on the host. No unit test: jsdom reports block for unknown elements and fakes ResizeObserver, so it was verified in the real app - cost if wrong: a regression here would not be caught by CI
- **Task 8:** Phone details footer labels are Start/Stop/Delete (the More sheet keeps the full ones); stat tiles stay 2x2 down to 300px; segmented radio labels wrap to two lines instead of overlapping - found in the GUI pass - cost if wrong: cosmetic
- **Task 8:** The details footer wraps to a second row in a 500px dialog (tablet portrait, narrow desktop) instead of cutting off Close - cost if wrong: cosmetic; alternative would be a wider dialog or shorter labels
- **Task 8:** On touch screens (pointer: coarse) option, checkbox and radio labels and sub-texts wrap instead of truncating, since there is no hover for the tooltip - cost if wrong: taller rows on touch

## Final whole-branch review

One fresh reviewer, static review of `35baac4..4c3e66e`. It did not run the app. Verdict: ready with fixes.
All Critical and Important findings were fixed in one pass, commit `0686aa4`; each new test failed first.

### Fixed

- **C1 (critical):** Cards view (every phone) filtered by tracker returned nothing; search and "(none)" save path also differed from the grid. Grid and cards now share `matchesExternalFilters`.
- **I1:** queue and seeding fields had `min="0"`, so a stored -1 (unlimited) made the form invalid and nothing saved.
- **I2:** a second header click within 500 ms was undone. Verified by unit test only, not in live AG Grid.
- **I3:** desktop Cards view had no keyboard shortcuts.
- **I4:** Enter in the typeahead save-path field blurred it instead of submitting. Unit test checks focus and commit, not a real form submit.
- **I5:** one invalid field held back every change in its pane.
- **I6:** negative bandwidth limits were sent to the server.

The GUI pass was run before these fixes and was not repeated after them.

### Rulings on what the reviewer set aside

- **Selected torrents hidden by a filter stay selected in Cards:** stands, the grid is expected to do the same (not verified) - a bulk action could hit a hidden torrent.
- **Grid column filters do not apply in Cards:** stands, the spec names `FilterService.filtered()` - a filtered grid shows more rows as cards.
- **Connect in settings returns to the torrent list:** stands (Task 6 ruling) - one extra navigation.
- **Duplicate toast no longer selects the existing torrent:** stands, spec 4.2 - users lose the auto-selection.
- **Double-click setting visible on phone:** stands, harmless - a setting with no effect on that device.
- **Grid state saved up to 500 ms after the grid is destroyed:** stands, predates the branch - none known.
- **Hard-coded English tab labels in details:** stands for this branch, predates it - Hungarian users see English tabs.
- **Bottom sheet inside `.modal-footer` (a container) on old WebViews:** unverified, check when a WebView target is chosen - sheet positioned against the footer.
- **Extra touch actions (Set default, Clear):** stands - one bar button each to remove.

## Deferred minors

1. Transfer sheet lacks current speeds and free space (spec 2.4); the phone footer behind it shows them.
2. "Card sort default" (spec 5.3) is missing from the Torrent list pane.
3. "Show in folder" is not gated by `localFileSystem`; on mobile it is a permanently disabled entry.
4. "Selection" status bar widget shows a stale total in Cards (widget off by default).
5. A failed save reverts a toggle but leaves its dependent fields enabled.
6. Reverting a failed removal of a path-mapping row throws.
7. Narrow settings rebuilds the page between menu and pane (refetches preferences, loses menu scroll).
8. Server picker: arrow keys switch and close at once; suggestion is Enter or pointer click.
9. Folder and magnet duplicates get no "Open Details"; magnet message is empty.
10. Turtle switch stays flipped if the toggle command fails.
11. Long file and folder names in the tree on touch are cut with no way to read them.
12. Dropdown can open very short when neither side fits.
13. Stale text: `leaveSettingsPage` comment; `CLAUDE.md` still describes a separate `pages/qb-settings/:pane` page.
14. Capacitor: the phone query uses viewport height; a keyboard could flip a landscape tablet to phone.
15. Test "phone footer uses the short labels, the More sheet the full ones" never opens the sheet.
16. "Sorts 12000 torrents in under 50 ms" is a wall-clock assertion, may be flaky on slow CI.
17. Seen in the GUI pass: Settings opened by a dev reload shows an empty Servers list (only login and main load it).
18. Seen in the GUI pass: tapping the server in use does nothing and says nothing.
19. Seen in the GUI pass: console `AG Grid: error #4` on returning to the list; probably the fake server, not confirmed.

## GUI pass

Headless (xvfb) Electron in `start:desktop`, `start:phone` and `start:tablet` modes against a fake qBittorrent server.
Found and fixed: drawer never activating, phone footer labels, stat tiles, segmented labels, footer overflow,
truncated setting labels. With 12,000 torrents on phone: 60 fps scrolling, search about 20 ms.

Not covered: a real qBittorrent server, a real touch device, the on-screen keyboard, native file dialogs
(import/export), OS file opening and duplicate toasts, login page on tablet, Hungarian wording.

## Not yet done

- The items under "Not covered" above.
- Tests whose RED run was skipped (plan 1 task 9, plan 2 task 7): the reviewer read only their titles; still unproven.
- `index.html` viewport lacks `viewport-fit=cover`, so safe-area padding is inert until Capacitor.
- When implementation is accepted: remove `docs/` in its own commit, then open the PR.

## Owner review and follow-up fixes

Owner rulings on the open questions:

- **Connect in settings returns to the torrent list:** stays.
- **Duplicate torrent:** the toast stays, and the existing torrent is selected and scrolled to again (`UI_SCROLL_TO_TORRENT`, now handled by the grid and the cards) - only when the list shows it; filters are never cleared.
- **Selected torrents hidden by a filter:** only visible torrents may be acted on. The cards drop hidden torrents from the selection; the grid deselects rows a filter hides (`onModelUpdated`), since AG Grid keeps them selected by default.
- **Extra touch actions (Set default, Clear):** stand.
- **Managers in settings:** lists, as decided in the brainstorm. On a narrow window a list pane (`fillHeight`) fills the height so its action bar sits at the bottom.

Deferred minors fixed: 1 (Transfer sheet shows speeds next to limits, and free space), 2 (card sort in the Torrent list pane, shown in cards view and on phone; the sort is kept, so it is the default), 3 (open destination left out without `localFileSystem`), 5 (a reverted value now emits, so dependent fields follow), 6 (`rowFactories` let a failed save rebuild path-mapping rows; without one the rows stay instead of throwing), 10 (turtle switch follows the server state on every poll), 13 (comment and CLAUDE.md), 18 (tapping the server in use explains why it cannot be edited).

RED checks done by mutation: plan 1 task 9 (action bar overflow, disabled, danger) and plan 2 task 7 (view choice) tests fail when the code is broken.

Still open: minor 14 and `viewport-fit=cover` (for the future Capacitor issue, owner decision), and the items under "Not covered". Done on 2026-12-23/24: the details tab labels come from the language files, minor 11 by the file tree redesign (below), the details footer drops Close and spreads its actions, and the owner's visual pass of the details view.

Part 6 (2026-12-24 plan), minors fixed:

- 4: in cards view the Selection widget counts the filtered cards.
- 7: one `settings` route with componentless children, so the page stays alive between menu and pane; the shell also keeps the menu scroll position.
- 8: a pointer click or Enter switches servers, arrow keys and Space only move the choice. Enter also calls `preventDefault`, or the same key press would reopen the picker from the button that gets the focus back (seen in Electron).
- 9: folder adds pass the info hash; magnet links are one job each, with hash and name read from the link; a duplicate without a name says "Nothing was added."
- 12: a menu that fits on neither side opens on the roomier one (checked with real Popper in Electron: 54 px before, 404 px after).
- 15: the phone footer test now opens the More sheet.
- 16: the sort timing bound is 500 ms and only catches a quadratic sort.
- 17: the servers manager loads the server list itself.
- 19: the grid gets its rows in `init` and transactions tolerate missing rows. Not yet confirmed in the real app: open the list, go to Settings and back with the console open; `AG Grid: error #4` should be gone.

RED checks by mutation for plan 2 task 5 and plan 3 tasks 1-2: every named test failed, none had to be fixed.

Self-review of part 6 (no fresh reviewer), deferred:

- Two `.torrent` files with the same hash in one folder add are merged by the add queue: the second gets no notice and its source file stays.
- A screen reader "activate" on a server row only checks the radio; Enter is needed to switch.

Security review finding (after `cb704b9`), fixed: the delete dialog read the selection only on confirm, so a duplicate add selecting another torrent while the dialog was open would have deleted that one. `UI_TORRENT_DELETE_REQUEST` now pins the hashes at request time for the dialog and for `TORRENT_DELETE_CONFIRM`; after a delete only the deleted torrents leave the selection.

## Handoff (continuing on another machine)

State: all five plans implemented, final review fixes and the owner follow-up above are committed; lint and every test pass. Nothing is in progress.

Next steps, in order:

1. Owner visual pass of the follow-up (`npm run start:phone`, then `start:desktop`): servers/tags/categories action bar at the bottom on phone, Transfer sheet rows, card sort in Settings > Torrent list, adding a duplicate torrent with and without a filter, a filter hiding selected torrents.
2. Fix what that pass finds. Decide which open minors (list above) are fixed on this branch and which go to new issues.
3. Only when the owner says implementation is accepted: remove `docs/` in its own commit `#397: removed spec and plan`, then open the PR with the `bb-issue-pr` skill (`Fixes #397`).

Notes for the agent: specs, plans and this file are the context - read this file first, then the spec. Owner writes in Hungarian. When editing files with Python on Windows, write with `newline='\n'`: the repo is LF and text-mode writes add CRLF.

## File tree redesign (owner request, 2026-12-23)

Why: long file names cannot be read on touch, and the tree's own Edit/Save/Cancel mode differs from how the rest of the app works (selection + action bar, instant changes). Inspired by qBitController's Files tab.

Decided by the owner:

- **Layout by width, as today:** narrow (< 560px) = cards, the name wraps over as many lines as it needs, then progress bar, then "priority - done / size - %". Wide = plain dense one-line rows (no card frame), selection shown like the manager lists.
- **Interaction = the cards model:**
  - touch: tap on a file does nothing, tap on a folder expands/collapses, the chevron always toggles; long press selects and starts selection mode, then taps toggle;
  - mouse (as VS Code's explorer): a click selects; on a folder it also expands/collapses, like a tap. Ctrl/Shift click only changes the selection (never toggles), so several folders can be picked without the tree jumping. Right click opens the same actions as a context menu. No double click action.
- **Checkbox stays** (include/exclude), in both hosts; priority also offers "Do not download" (priority 0), the two stay in sync as today.
- **Actions, on the selection, applied at once:** priority (Do not download / Normal / High / Maximum), rename (one file or folder only; disabled for more), select all, invert selection, clear selection. A folder's priority applies to every file in it.
- **Edit mode goes away:** no Edit/Save/Cancel, no unsaved-changes guard on the Content tab, no inline rename inputs. Rename opens a small dialog with the name validation of today (`INVALID_FILENAME_CHARS`, not empty).

Builder's calls:

- The tree keeps one output for both hosts, emitted after every action with the full `{ files, renames }` (today's `FileTreeSaveEvent`): details saves it at once (`saveFileChanges`), add torrent stores it in the draft as today. `editModeChange`, `allowEdit`, `startInEditMode` and the details `editMode` context go.
- Selection bar: inside the tree, at its bottom, an `app-bb-action-bar` shown while something is selected (header line "N selected" with clear), so both hosts get it without wiring.
- Variable card heights on narrow: a custom `VirtualScrollStrategy` with per-node heights. Names wrap anywhere (`word-break: break-all`), so the line count is computed from per-character widths (`CanvasRenderingContext2D.measureText`, the tree's font) and the available width (container width - indent - icon/checkbox); recomputed on width change. Wide rows keep the fixed 36px.
- Filter, expand all and collapse all stay in the toolbar.

Implemented (not yet committed, no visual pass yet):

- `bb-file-tree` rewritten: output `changed: FileTreeChange` (renamed from `FileTreeSaveEvent`) plus `statsChange`; inputs `files`, `expandAll`, `showMeta`, `hideProgress`. The tree works on copies of the input files.
- `file-tree-layout.ts`: `VariableSizeScrollStrategy`, `lineCount`, `cardHeight`, `cardNameWidth`, `canvasMeasure`. The `CARD` constants must stay in step with the narrow styles in `bb-file-tree.scss` (commented there).
- New `modals/rename-file` dialog: rejects empty names, `INVALID_FILENAME_CHARS` and a name already used next to it (new `validation.taken` string).
- A selected row the filter hides is dropped from the selection. Escape clears it. On touch the context menu is suppressed (the long press selects).
- Removed: the add-torrent "finish editing" files-tab issue and its strings, the `bb-file-tree.confirm` strings, `treeInEditMode`, the Content tab dirty guard, the `editMode` details context (`TorrentDetailsContext` is now a plain record) and `UI_RENAME_FILES` passing it.
- Folder rows show the summed size, downloaded part and progress, and the priority their included files share (Normal when mixed, Skipped when none).
