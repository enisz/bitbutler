# 🤝 Contributing to BitButler

To maintain a high-quality codebase and a smooth automated release pipeline, we follow a structured development workflow. Please adhere to these guidelines to keep our "Butler" happy.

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

We use **Husky** and **lint-staged** to ensure code is formatted and linted before it reaches the repo. Your commit messages must reference the Issue ID.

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
- Run the linter, unit tests, a compile check and Windows/Linux packaging. Each step runs only when the files it covers have changed.

### 4. Merging

When your PR is squash-merged, accept GitHub's default commit message (`<PR title> (#<PR number>)`) - there's no need to manually prepend the issue ID.

## 🚀 Build & Release Process

Releases are completely automated via GitHub Actions:

1. A maintainer runs the **Release** workflow.
2. The version bump type is selected (`patch`, `minor`, or `major`).
3. The system automatically updates `package.json`, tags the commit, and compiles the UI.
4. `electron-builder` generates all configured binaries:
   - **Windows:** NSIS Installer, Portable, and ZIP
   - **Linux:** AppImage, DEB, RPM, Snap, and Tarball
5. The binaries are attached to a GitHub Release, which the workflow then publishes.

The release notes are generated from merged PR titles. PRs labeled `maintenance` or `chore` are excluded from the changelog (and the in-app "What's new" modal).

## 🛠 Quality Standards

- **Linting:** Ensure `npm run lint` passes before pushing.
- **Formatting:** We use **Prettier**. The pre-commit hook handles this, but you can run `npm run format` manually.
- **Testing:** Ensure `npm test` does not fail. We're aiming for high coverage as the project grows!
- **Convention checks:** If you change anything under `.claude/hooks/`, run `npm run test:hooks` (CI does not run it).

## 🌍 Adding a Language

The language code is the translation file's name (`us`, `hu`). To add one, here with the code `xx`:

1. Copy `packages/app/public/i18n/us.json` to `xx.json` and translate the values. Keep every key.
2. Add the new language's name under the `language` key in **every** file in that folder.
3. In `packages/app/src/app/models/general-settings.model.ts`, add it to `LANGUAGE_LOCALE_MAP` and `LANGUAGE_NATIVE_NAMES`. The language pickers are built from these.
4. In `packages/app/src/app/app.config.ts`, register the Angular locale data with `registerLocaleData`.
5. In `packages/app/src/app/app.ts`, add a case with the `ngx-timeago` strings to `setTimeagoLanguage`.
6. In `packages/app/src/app/pages/main/grid/grid.lib.ts`, select the matching AG Grid locale. It currently chooses only between Hungarian and English.
7. Update the tests that list the available languages (e.g. `login.spec.ts`) and the language list in `README.md`.

The Electron tray and menu read the same translation files, so they need no extra step.

---

_Thank you for helping make BitButler better!_
