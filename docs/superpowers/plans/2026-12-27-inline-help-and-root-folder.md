# Inline help and the root folder option

Handoff for issue #397, 2026-12-27. Part 1 is done and on the branch. Part 2 is not started.

## Part 1: done

- 45 of the 53 `bb-popover`s are gone, replaced by one short inline line (`.form-text`, `.bb-option__sub`, `[sub]`) or removed where they repeated the label.
- 8 remain, all in torrent details: Seeds, Peers, Wasted, Reannounce In, Last Seen Complete, Pieces, Info Hash v1 and v2.
- `bb-popover` is now a button that opens on click, tap or keyboard, not on hover. Enter on it does not copy the row around it.
- `app-save-path-select` has a `help` input and no longer has the `[bbLabelExtra]` slot. The floating label workaround in `styles.scss` is gone.
- Last Seen Complete showed `last_activity`. It now shows `seen_complete`, or `-` when there is none.
- The Name help text said that the root folder is renamed too. qBittorrent only changes the displayed name, so the text now says that.
- Unused strings were removed from `us.json` and `hu.json`. The Hungarian texts need a read by the user.
- Checks: the full test suite and the build passed before the last two fixes (Last Seen Complete, Name text). After them, lint and the add torrent and torrent details specs passed.
- Not checked: how it looks in the running app.

## Part 2: to do, the root folder option

Problem: the app sends only `root_folder`. qBittorrent reads it up to 4.3.1. From 4.3.2 (WebAPI 2.7.0) it reads `contentLayout` instead, so "Create folder" and "No folder" have no effect there. Found in the qBittorrent source, not yet tried on a server.

1. In `addTorrent` (`packages/electron/src/qb/torrent-details.ts`), when `root_folder` is set, also send `contentLayout`: `true` becomes `Subfolder`, `false` becomes `NoSubfolder`. Each version ignores the one it does not know, so no version check is needed.
2. "Default" keeps sending neither, so the server setting applies.
3. Add cases to `torrent-details.spec.ts` for `true`, `false` and unset.
4. Try all three options on a real server of 4.3.2 or newer, with a torrent that has a folder and one that does not.
5. Known limit: up to 4.3.1, `true` only keeps a folder that the torrent already has. It does not create one.

## Part 3: to do, look and wrap up

1. Look at add torrent (all three input modes), torrent details, limits, Set Path, Set Category, Import Torrents and Settings, on a phone width and on desktop.
2. Open question: the Links hint repeats "(one per line)" from its label. Suggested text: "Magnet links or .torrent URLs".
3. Check on desktop that the "Overwrite existing categories" subtitle in the import modal is not cut off too early.
4. Run the full `npm test`, lint and the build once at the end.
