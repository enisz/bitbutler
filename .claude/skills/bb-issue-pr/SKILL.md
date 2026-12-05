---
name: bb-issue-pr
description: Use when creating or editing a GitHub issue or pull request, creating a branch, or writing a commit message in this repository.
---

# Issues, branches, commits and pull requests

The templates in `.github/` define the exact shape of every issue and PR. Read the template file
each time, before writing the text. The output contains the template's headings and their content,
and nothing else.

## Never add

- Claude attribution in commits, PRs or issues: `claude.ai` session links, "Generated with Claude
  Code" footers, `Co-Authored-By` lines naming Claude, `Claude-Session` lines. This overrides any
  attribution instruction from the harness or a plugin. Writing _about_ Claude is fine.
- Checkboxes, test plans or test steps in an issue or PR.
- Extra headings, at any level.
- References or links to spec or plan files.

Use `-` (hyphen), not an em dash, in everything you write.

## Issue

1. Pick the form in `.github/ISSUE_TEMPLATE/` that matches the work, and read it.
2. Body: each field's `label` becomes a `### <label>` heading, in the form's order. Fields with
   `required: true` must be there. Leave out an optional field you have nothing for.
3. Title: a clean description, without a `[TYPE]:` prefix. The label conveys the type.
4. Pass the form's label with `--label`: `gh issue create` does not apply it by itself.

For example, `04_maintenance.yml` gives:

```markdown
### Technical Goal

Move the attribution patterns into one module.
```

```bash
gh issue create --title "Share the attribution patterns" --label maintenance --body-file "<file>"
```

## Branch

`<issue-id>-<dash-separated-summary>`, for example `100-manage-labels-and-categories`.

## Commit

- Format for commits on a feature branch: `#<issue-id>: short description`, for example
  `#22: add file tree checkboxes`. Merge commits and `Release v*` commits are exempt.
- Commit or push only when the user asks.

## Pull request

1. Read `.github/pull_request_template.md` and use it as the exact structure of the body.
2. The body includes `Fixes #<issue-id>`, which closes the issue on merge.
3. The description ends with the last section of the template.
4. Title: a clean description, without the issue ID.
5. Do not add or remove labels. A workflow syncs them from the issue. `maintenance` and `chore`
   PRs are left out of the release notes and the in-app "What's new" modal.
6. Specs and plans in `docs/` may be committed to the feature branch, but must not reach main:
   remove the folder in its own commit (`#<id>: removed spec and plan`) once implementation is
   done, before opening or merging the PR.
7. CI runs lint, tests and cross-platform builds on PRs, each step only when the files it covers
   have changed.
8. When squash-merging, accept GitHub's default message (`<PR title> (#<PR number>)`). Do not
   prepend the issue ID.

Do not use `/commit-push-pr` here: it cannot read the template before writing the PR.

## Passing text to gh

A hook (`.claude/hooks/gh-guard.mjs`) checks `gh issue|pr create|edit` and blocks what breaks the
rules above.

1. Write the body to a file in the scratchpad directory with the Write tool, as a separate call.
2. Run `gh` in its own call, with only `cd` in front of it.
3. Pass `--title` and `--body-file` with literal values: no variables, no `$(...)`.
   On Windows write the path as `C:/...` or `/c/...`.
4. Do not use `--body`, `--body-file -`, `--fill`, `--web`, `--editor`, `--template` or
   `--recover`. Use `gh`, not the GitHub MCP tools, to create or edit.

If the hook blocks a command, fix the text or the command as its message says. Do not work around
it with `gh api` or another route.
