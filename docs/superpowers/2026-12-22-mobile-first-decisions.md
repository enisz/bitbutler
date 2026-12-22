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
- **Task 3:** queue and seeding number fields reject empty and below -1 (qBittorrent's unlimited) and save_path/temp_path reject empty; one invalid field holds back saves for its whole pane until fixed - spec says invalid values are not sent - a toggle flipped next to an invalid field is not saved until the field is corrected

## Deferred minors

None recorded yet (the final review has not run).

## Not yet done

- Manual GUI checks from all plans (to be batched at plan 5 task 8).
- Final whole-branch review.
- `index.html` viewport lacks `viewport-fit=cover`, so safe-area padding is inert until Capacitor.
