# 🤝 Contributing to BitButler

To maintain a high-quality codebase and a smooth automated release pipeline, we follow a structured development workflow. Please adhere to these guidelines to keep our "Butler" happy.

## 🧭 Getting Started

The [README](../README.md#for-the-developers) lists what you need and how to run the app. If you have no write access to the repository, fork it and open the pull request from your fork.

The code is an npm workspaces monorepo:

| Folder              | What is in it                                                   |
| ------------------- | --------------------------------------------------------------- |
| `packages/app`      | The interface (Angular), the same on the desktop and on Android |
| `packages/electron` | The main process of the desktop app                             |
| `packages/core`     | Everything about qBittorrent, shared by the desktop and Android |
| `packages/mobile`   | What connects the interface to Android, and the Android project |
| `packages/shared`   | The types that the others share                                 |

[CLAUDE.md](../CLAUDE.md) describes the architecture in detail. It is written for an AI assistant, but it is just as useful for people.

## 🔄 The Development Cycle

### 1. Start with an Issue

Every change must be tracked by an issue. This ensures we can discuss features and document bugs before code is written.

- **🪲 Bug Report:** Use for fixing broken functionality.
- **🚀 Feature Request:** Use for proposing new ideas.
- **📈 Enhancement:** Use for improving an existing feature.
- **🧰 Maintenance:** For refactoring, updating dependencies, or cleaning up technical debt.
- **🤔 Something Else:** For anything that doesn't fit the above.

Issue titles should be clean descriptions - the template's label already conveys the type, so there's no need for a `[BUG]:`/`[FEATURE]:`/etc. prefix.

### 2. Branching & Commit Messages

**Husky** and **lint-staged** format and lint the changed files at every commit, and the linter runs on everything before a push. Your commit messages must reference the Issue ID.

- **Format:** `#IssueID: short description of the change`
- **Example:** `#14: implement automatic sorting for torrent grid`
- **Branch:** `<issue-id>-<dash-separated-summary>`, e.g. `100-manage-labels-and-categories`

The `commit-msg` hook also rejects Claude attribution lines in commit messages. Do not add them to issues or pull requests either.

### 3. Pull Requests & Automation

Our **BitButler PR Verification** workflow ensures the build never breaks. When opening a PR, follow these steps to trigger the automation:

1. **The Description:** You must include a reference to the issue using the "Fixes" keyword (e.g., `Fixes #123`). This ensures the issue closes automatically when merged.
2. **The Title:** Unlike commit messages, PR titles are a clean description without the issue ID. Make them descriptive (e.g., `Refactor grid sorting logic`).

Use the sections of the pull request template and nothing else.

**What the Butler does for you:** Once you open or edit your PR, our GitHub Action will:

- Sync the **Labels** from the linked issue to your PR for the release notes - no need to add labels manually. The check fails if the PR ends up without a label.
- Run the linter, the unit tests and the build. Each step runs only when the files it covers have changed, and the Windows and Linux packages are made only when something about the packaging has changed.
- Build an APK of "BitButler Developer" whenever the build runs, so the change can be tried on a phone. It is among the artifacts of the workflow run for 7 days, and it installs beside the released app.

### 4. Merging

When your PR is squash-merged, accept GitHub's default commit message (`<PR title> (#<PR number>)`) - there's no need to manually prepend the issue ID.

## 🚀 Build & Release Process

Releases are completely automated via GitHub Actions:

1. A maintainer runs the **Release** workflow.
2. The version bump type is selected (`patch`, `minor`, or `major`).
3. The linter and all the unit tests run.
4. The version is raised, and the logo is drawn again with the major version.
5. The app is built and packaged:
   - **Windows:** NSIS Installer, Portable, and ZIP
   - **Linux:** AppImage, DEB, RPM, Snap, and Tarball
   - **Android:** a signed APK
6. Only when every package is ready does the workflow commit the new version to `main` and tag it.
7. The files are attached to a GitHub Release, which the workflow then publishes.

The release notes are generated from merged PR titles. PRs labeled `maintenance` or `chore` (the label of "Something Else") are excluded from the changelog (and the in-app "What's new" modal).

## 🛠 Quality Standards

- **Linting:** Ensure `npm run lint` passes before pushing.
- **Formatting:** We use **Prettier**. The pre-commit hook handles this, but you can run `npm run format` manually.
- **Testing:** Ensure `npm test` does not fail. We're aiming for high coverage as the project grows!
- **Phone layout:** If you change the interface, look at it with `npm run start:phone` too.
- **Logo:** If you change the logo or `scripts/logo.mjs`, run `npm run test:logo`.
- **README pictures:** If your change shows on them, take them again with `npm run build` and `node .claude/skills/bb-screenshot/scripts/readme.mjs`. They show made-up torrents, never a real server.
- **Convention checks:** If you change anything under `.claude/hooks/`, run `npm run test:hooks` (CI does not run it).

## 🌍 Adding a Language

The language code is the translation file's name (`us`, `hu`). To add one, here with the code `xx`:

1. Copy `packages/app/public/i18n/us.json` to `xx.json` and translate the values. Keep every key: the app falls back to English for a missing one, but the tray and the menu do not.
2. In `packages/app/src/app/models/general-settings.model.ts`, add it to `LANGUAGE_LOCALE_MAP` and `LANGUAGE_NATIVE_NAMES`. The language pickers are built from these.
3. In `packages/app/src/app/app.config.ts`, register the Angular locale data with `registerLocaleData`.
4. In `packages/app/src/app/app.ts`, add a case with the `ngx-timeago` strings to `setTimeagoLanguage`.
5. In `packages/app/src/app/utils/shared-grid-options.ts`, select the matching AG Grid locale. It currently chooses only between Hungarian and English.
6. Update the tests that list the available languages (e.g. `login.spec.ts`) and the language list in `README.md`.

The Electron tray and menu read the same translation files, so they need no extra step.

---

_Thank you for helping make BitButler better!_
