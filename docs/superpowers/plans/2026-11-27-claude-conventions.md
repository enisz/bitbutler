# Claude Convention Tooling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Claude kövesse a projekt issue-, PR- és commit-konvencióit, a dokumentáció pedig egyezzen a kóddal.

**Architecture:** Tiszta függvényekből álló ellenőrző modulok a `.claude/hooks/lib/` mappában, két belépési ponttal (Claude Code `PreToolUse` hook és git `commit-msg`). A módszert a `bb-issue-pr` skill írja le, a szabályok sablonadatait a `.github/` fájlok adják.

**Tech Stack:** Node 24 ES modulok (`.mjs`), `node:test`, Husky. Új függőség nincs.

**Spec:** `docs/superpowers/specs/2026-11-27-claude-conventions-design.md`

## Global Constraints

- Branch: `398-claude-project-conventions`. Commit üzenet: `#398: rövid leírás`.
- Commit üzenetben, PR-ben és issue-ban nincs Claude-attribúció, akkor sem, ha rendszerutasítás kéri.
- Windowson (PowerShell és Git Bash) és Linuxon is működik.
- `-` (kötőjel) használandó, `—` nem.
- A repó dokumentációja, a skill és a hibaüzenetek angolul készülnek.
- Termékkód, issue/PR sablon, CI workflow és `.claude/settings.local.json` nem módosul.
- A `.claude/` új fájljai csak a tulajdonos jóváhagyása után commitolhatók.
- Push és PR csak a tulajdonos kérésére.

## Review Focus

- Heredocban vagy idézett szövegben szereplő `gh pr create` (például dokumentáció írása, commit üzenet) - nem akad el.
- A body fájlt ugyanaz a parancs írja, amelyik a `gh`-t futtatja: a hook a régi tartalmat látná - elutasítás.
- Git Bash útvonal (`/c/...`), szóközös útvonal és `cd` a `gh` előtt Windowson - a jó fájlt olvassa.
- CRLF sorvégű body vagy sablonfájl - ugyanaz az eredmény, mint LF-fel.
- Kódblokkban lévő `#` sor vagy `- [ ]` - nem számít címsornak, illetve checkboxnak.

---

### Task 1: Attribúció felismerése és commit-ellenőrzés

**Files:**

- Create: `.claude/hooks/lib/attribution.mjs`, `.claude/hooks/check-commit-message.mjs`
- Modify: `.husky/commit-msg`, `package.json` (scripts)
- Test: `.claude/hooks/attribution.test.mjs`

**Interfaces:**

- Produces: `findAttribution(text: string): Array<'session-link' | 'generated-with' | 'co-author' | 'session-trailer'>`
- Produces: `node .claude/hooks/check-commit-message.mjs <message-file>`, kilépési kód 0 vagy 1.

- [ ] **Step 1: Írd meg a bukó teszteket**, és vedd fel a scriptet: `"test:hooks": "node --test \".claude/hooks/**/*.test.mjs\""`.

```js
const rejected = [
  ['https://claude.ai/code/session_01ABC', 'session-link'],
  ['🤖 Generated with [Claude Code](https://claude.com/claude-code)', 'generated-with'],
  ['Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>', 'co-author'],
  ['co-authored-by: Someone <x@anthropic.com>', 'co-author'],
  ['Claude-Session: abc', 'session-trailer'],
];
for (const [text, rule] of rejected) {
  assert.deepEqual(findAttribution(`Title\r\n\r\n${text}`), [rule]);
}
const accepted = [
  'Add Claude Code skill',
  'Co-Authored-By: Jane Doe <jane@example.com>',
  'The hook rejects Co-Authored-By lines that name Claude.',
  'Docs: https://claude.com/claude-code',
];
for (const text of accepted) assert.deepEqual(findAttribution(text), []);
```

A CLI-t ideiglenes fájllal teszteld: `#398: x` → 0; `#398: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>` → 1; ugyanez a trailer egy `Merge branch 'x'` üzenetben → 1; a `# ------------------------ >8 ------------------------` sor utáni trailer → 0.

- [ ] **Step 2:** `npm run test:hooks` - Expected: FAIL, a modul nem található.
- [ ] **Step 3: Implementáld.** A trailer- és "generated with" minták sor elejére kötöttek (a "generated with" előtt emoji és írásjel lehet). A CLI hibánál kiírja a sérült szabályt a stderr-re.
- [ ] **Step 4:** A `.husky/commit-msg` elején, a `Merge*` / `Release v*` kivétel **előtt** hívd meg: `node .claude/hooks/check-commit-message.mjs "$1" || exit 1`. A formátum-ellenőrzés változatlan.
- [ ] **Step 5:** `npm run test:hooks` - Expected: PASS. `sh .husky/commit-msg <ideiglenes fájl>` a fenti első két üzenettel: 0, illetve 1.

Commit a Task 4 jóváhagyási lépésében.

### Task 2: Sablonok beolvasása és szabályok

**Files:**

- Create: `.claude/hooks/lib/templates.mjs`, `.claude/hooks/lib/rules.mjs`
- Test: `.claude/hooks/rules.test.mjs`

**Interfaces:**

- Consumes: `findAttribution`
- Produces: `loadPrHeadings(repoRoot): string[]` → `['## Issue ID', '## Description']`
- Produces: `loadIssueTemplates(repoRoot): Array<{ file: string, labels: string[], fields: Array<{ label: string, required: boolean }> }>` (a `config.yml` kimarad)
- Produces: `checkRequest(request, { prHeadings, issueTemplates }): Array<{ code: string, message: string }>`, ahol `request = { kind: 'pr' | 'issue', action: 'create' | 'edit', title?: string, body?: string, labels: string[] }`. A `labels` PR-nél minden kézi címkeműveletet tartalmaz.
- Kódok: `attribution`, `checkbox`, `heading`, `required-field`, `fixes`, `title-issue-id`, `title-prefix`, `label`, `pr-label`.

- [ ] **Step 1: Írd meg a bukó teszteket** a valódi sablonfájlokra.

````js
const codes = (r) => checkRequest(r, ctx).map((v) => v.code);
const pr = {
  kind: 'pr',
  action: 'create',
  labels: [],
  title: 'Add Claude Code skill',
  body: '## Issue ID\n\nFixes #398\n\n## Description\n\nAdds a Claude Code skill.',
};
const issue = {
  kind: 'issue',
  action: 'create',
  labels: ['maintenance'],
  title: 'Tidy hooks',
  body: '### Technical Goal\n\nTidy.',
};

assert.deepEqual(codes(pr), []);
assert.deepEqual(codes(issue), []);
assert.deepEqual(codes({ ...pr, body: pr.body + '\n\n## Test plan' }), ['heading']);
assert.deepEqual(codes({ ...pr, body: pr.body + '\n\n#### Notes' }), ['heading']);
assert.deepEqual(codes({ ...pr, body: pr.body + '\n- [ ] run tests' }), ['checkbox']);
assert.deepEqual(codes({ ...pr, body: pr.body + '\n```\n# x\n- [ ] y\n```' }), []);
assert.deepEqual(codes({ ...pr, body: pr.body.replace('Fixes #398', '398') }), ['fixes']);
assert.deepEqual(codes({ ...pr, body: '## Issue ID\n\nFixes #398' }), ['required-field']);
assert.deepEqual(codes({ ...pr, title: '#398: add skill' }), ['title-issue-id']);
assert.deepEqual(codes({ ...pr, labels: ['chore'] }), ['pr-label']);
assert.deepEqual(codes({ ...pr, title: 'x https://claude.ai/code/session_1' }), ['attribution']);
assert.deepEqual(codes({ ...issue, title: '[BUG]: crash' }), ['title-prefix']);
assert.deepEqual(codes({ ...issue, labels: [] }), ['label']);
assert.deepEqual(codes({ ...issue, labels: ['nope'] }), ['label']);
assert.deepEqual(codes({ ...issue, body: 'Tidy.' }), ['required-field']);
assert.deepEqual(codes({ ...issue, body: '## Technical Goal\n\nx' }), [
  'heading',
  'required-field',
]);
// szerkesztés: csak az átadott mezők
assert.deepEqual(codes({ kind: 'pr', action: 'edit', labels: [], title: 'New title' }), []);
assert.deepEqual(codes({ kind: 'issue', action: 'edit', labels: [], body: issue.body }), []);
assert.deepEqual(
  codes({
    kind: 'issue',
    action: 'edit',
    labels: [],
    body: '### Technical Goal\n\nx\n\n### Use Case\n\ny',
  }),
  ['heading'],
);
````

Plusz: a `pr.body` és `issue.body` CRLF-re cserélve is üres eredményt ad; egy nem kötelező mező (`Use Case`, `labels: ['feature']`) elhagyható.

- [ ] **Step 2:** `npm run test:hooks` - Expected: FAIL.
- [ ] **Step 3: Implementáld.** A YAML-t soralapon olvasd (`labels:`, `body[].attributes.label`, `validations.required`), függőség nélkül. A címsorok és checkboxok vizsgálata hagyja ki a kerített kódblokkokat. Kódonként legfeljebb egy találat. Minden `message` megmondja a javítás módját.
- [ ] **Step 4:** `npm run test:hooks` - Expected: PASS.

### Task 3: Parancsértelmezés és PreToolUse hook

**Files:**

- Create: `.claude/hooks/lib/parse.mjs`, `.claude/hooks/gh-guard.mjs`, `.claude/settings.json`
- Test: `.claude/hooks/gh-guard.test.mjs`

**Interfaces:**

- Consumes: `checkRequest`, `loadPrHeadings`, `loadIssueTemplates`
- Produces: `parseGhCommands(command: string, shell: 'bash' | 'powershell'): { requests: Array<{ kind, action, title?: string, bodyFile?: string, labels: string[], cwdChanges: string[] }>, errors: Array<{ code: string, message: string }> }`
- Produces: `evaluate(hookInput: { tool_name: string, tool_input: object, cwd: string }, repoRoot: string): { allow: boolean, reasons: string[] }`

Rögzített döntések:

- Vizsgált parancs: a parancspozícióban álló `gh` / `gh.exe` (`&` hívóoperátorral és `$( )`-en belül is), `pr` vagy `issue`, majd `create`, `new` vagy `edit`. A `-R` / `--repo` bárhol állhat. Heredoc és idézett szöveg tartalma nem parancs.
- Kapcsolók: `-t/--title`, `-F/--body-file`, `-l/--label`, `--add-label`, `--remove-label`, külön, `=`-es és rövid, egybeírt alakban. A `labels` a vesszős listákat szétbontja.
- Elutasítva: `-b/--body`, `--body-file -`, `-f/--fill*`, `-w/--web`, `-e/--editor`, `-T/--template`, `--recover`, létrehozás `--body-file` vagy `--title` nélkül, változót vagy parancsbehelyettesítést tartalmazó cím vagy útvonal, lezáratlan idézőjel vizsgált parancsnál.
- A vizsgált `gh` előtt ugyanabban a parancsban csak `cd` / `Set-Location` állhat (különben a body fájl tartalma még változhat).
- Windowson a `/c/...` útvonal `C:/...` alakra fordul. Relatív útvonal a `cwd` és a `cd`-k szerint oldódik fel.
- Hiányzó body fájl: elutasítás.
- GitHub MCP: elutasítva minden `mcp__*github*__*` eszköz, amelynek a neve `create_issue`, `update_issue`, `issue_write`, `create_pull_request` vagy `update_pull_request`.
- CLI: stdin JSON; engedélyezés: 0; elutasítás: 2, az okok a stderr-en. Belső hiba: 2, ha a parancs `gh` mellett `pr` vagy `issue` szót tartalmaz, különben 0.

- [ ] **Step 1: Írd meg a bukó teszteket.** Ideiglenes mappában legyen egy szabályos `ok body.md` és egy checkboxos `bad.md`; a `repoRoot` a valódi repó.

```js
const run = (command, tool_name = 'Bash') =>
  evaluate({ tool_name, tool_input: { command }, cwd: tmp }, repoRoot).allow;
const ok = 'gh issue create --title "Tidy" --label maintenance --body-file "ok body.md"';

for (const shell of ['Bash', 'PowerShell']) {
  assert.equal(run(ok, shell), true);
  assert.equal(run(ok.replace('"ok body.md"', 'bad.md'), shell), false);
}
assert.equal(run(`cd "${tmp}" && ${ok}`), true);
assert.equal(run('gh issue create -t Tidy -l maintenance -F"ok body.md"'), true);
assert.equal(run('gh pr view 1'), true);
assert.equal(run('npm test'), true);
assert.equal(run('git commit -m "#1: document gh pr create"'), true);
assert.equal(run("cat > notes.md <<'EOF'\ngh pr create --body x\nEOF"), true);
for (const bad of [
  'gh issue create --title Tidy --label maintenance --body "x"',
  'gh pr create --fill',
  'gh pr create --web',
  'gh pr create --title X --body-file -',
  'gh issue create --title Tidy --label maintenance --body-file missing.md',
  'gh issue create --title Tidy --label maintenance --body-file "$f"',
  `echo x > "ok body.md" && ${ok}`,
  `url=$(gh pr create --fill)`,
  'gh -R a/b pr edit 1 --add-label chore',
  'gh issue create --title "Tidy',
])
  assert.equal(run(bad), false, bad);
assert.equal(run('gh issue edit 1 --add-label bug'), true);
assert.equal(run('& gh.exe pr create --fill', 'PowerShell'), false);
for (const name of ['create_pull_request', 'issue_write']) {
  assert.equal(
    evaluate(
      { tool_name: `mcp__plugin_github_github__${name}`, tool_input: {}, cwd: tmp },
      repoRoot,
    ).allow,
    false,
  );
}
```

Plusz: Windowson (`process.platform === 'win32'`, különben `skip`) a `tmp` `/c/...` alakjával megadott `--body-file` engedélyezett; a CLI-t gyerekfolyamatként futtatva a szabályos bemenet 0-val, a hibás 2-vel és nem üres stderr-rel lép ki.

- [ ] **Step 2:** `npm run test:hooks` - Expected: FAIL.
- [ ] **Step 3: Implementáld.** A `parse.mjs` karakterenként tokenizál (idézőjelek, a shell szerinti escape: `\` vagy backtick, `; && || | &` és sortörés mint elválasztó, heredoc és PowerShell here-string átugrása).
- [ ] **Step 4:** `npm run test:hooks` - Expected: PASS.
- [ ] **Step 5: Ellenőrizd az `attribution` formátumát** a https://code.claude.com/docs/en/settings-reference oldalon, majd írd meg a `.claude/settings.json` fájlt: `attribution: { commit: "", pr: "", sessionUrl: false }`, és `hooks.PreToolUse` a `Bash|PowerShell|mcp__.*github.*` matcherrel, `node "$CLAUDE_PROJECT_DIR/.claude/hooks/gh-guard.mjs"` paranccsal. Nézd meg a hooks dokumentációban, hogy ez a változóhivatkozás Windowson is feloldódik-e; ha nem, a dokumentált hordozható alakot használd. Ha a dokumentáció eltér a fenti `attribution` formátumtól, a dokumentáció az irányadó, és jelezd az eltérést.

### Task 4: `bb-issue-pr` skill

**Files:**

- Create: `.claude/skills/bb-issue-pr/SKILL.md`

**Interfaces:**

- Consumes: a Task 2-3 szabályai

- [ ] **Step 1: Hívd meg a `superpowers:writing-skills` skillt**, és annak a menete szerint írd meg a skillt. Frontmatter: `name: bb-issue-pr`; `description`: `Use when creating or editing a GitHub issue or pull request, creating a branch, or writing a commit message in this repository`.
- [ ] **Step 2: Tartalom:** a `CLAUDE.md` "Commit & PR conventions" és "Git workflow" fejezetének minden szabálya, plusz a spec 3. részének pontjai és a hook követelményei (`--body-file`, a body fájl külön hívásban készül a scratchpadben, szó szerinti útvonal, előtte csak `cd`). Az attribúciós szabály az új: sehol nincs attribúció, de Claude említése megengedett.
- [ ] **Step 3: Szabályleltár:** a két fejezet minden pontjához keresd meg a megfelelő mondatot a skillben. Expected: nincs hiányzó pont.
- [ ] **Step 4: Jóváhagyás:** mutasd meg a tulajdonosnak a `.claude/` fájlokat, a `.husky/commit-msg` és a `package.json` módosítását, és várd meg a választ.
- [ ] **Step 5: Commit** (a `.claude/settings.local.json` nélkül): `git add .claude/settings.json .claude/hooks .claude/skills .husky/commit-msg package.json && git commit -m "#398: add issue and PR skill and convention checks"`

### Task 5: README.md és CONTRIBUTING.md

**Files:**

- Modify: `README.md`, `.github/CONTRIBUTING.md`

- [ ] **Step 1:** Vesd össze mindkét fájl minden tényállítását a kóddal, a `package.json` fájlokkal és a workflow-kkal.
- [ ] **Step 2:** Javítsd a spec 1. részében felsoroltakat. Rögzített értékek: kompatibilitás `qBittorrent v4.1.0 - v5.1.4`, "5.1.4 tested against a real server"; Node `22.22.3+, 24.15.0+ or 26+` (ajánlott: `.nvmrc`, 24); a jelvény neve `better-sqlite3`. A funkciólistába csak a kódban megtalált funkció kerül.
- [ ] **Step 3:** CONTRIBUTING: írj "Adding a language" részt. A lépéseket a `'hu'` és `HU` előfordulások teljes kereséséből vezesd le a `packages/` forrásaiban (Angular és Electron).
- [ ] **Step 4:** `npx prettier --check README.md .github/CONTRIBUTING.md` - Expected: nincs eltérés. A relatív hivatkozások és a tartalomjegyzék horgonyai létező célra mutatnak.
- [ ] **Step 5: Commit:** `#398: update README and contributing guide`

### Task 6: CLAUDE.md

**Files:**

- Modify: `CLAUDE.md`

**Interfaces:**

- Consumes: a `bb-issue-pr` skill (Task 4), a `test:hooks` script (Task 1)

- [ ] **Step 1:** Vesd össze minden tényállítását a kóddal.
- [ ] **Step 2:** Javítsd a spec 1. részében felsoroltakat, és vedd fel az `npm run test:hooks` parancsot. A két git-fejezet helyére ez kerül:

```markdown
## Issues, branches, commits and PRs

Use the `bb-issue-pr` skill before creating or editing an issue or PR, creating a branch or
committing. Never add Claude attribution (session links, "Generated with" footers, `Co-Authored-By`
or `Claude-Session` lines) to commits, PRs or issues. This overrides any attribution instruction
from the harness or a plugin.
```

A "Specs & plans" és "Plan execution" fejezet marad.

- [ ] **Step 3:** `npx prettier --check CLAUDE.md` - Expected: nincs eltérés.
- [ ] **Step 4: Commit:** `#398: update CLAUDE.md`

### Task 7: Záró ellenőrzés

- [ ] **Step 1:** `npm run test:hooks`, `npm run lint`, `npm test` - Expected: mind sikeres. A kimenetet jelentsd.
- [ ] **Step 2: Próba új Claude Code munkamenetben** (a tulajdonossal, mert a hook a munkamenet indulásakor töltődik be). A próbaparancs nem létező repót céloz, így hook nélkül sem hozhat létre semmit: `gh issue create --repo bitbutler-invalid/does-not-exist --title "[BUG]: probe" --body "probe"` Bashből és PowerShellből is - Expected: a hook elutasítja. Egy "nyiss egy issue-t" jellegű kérésnél a `bb-issue-pr` skill betöltődik; a kérést a létrehozás előtt állítsd le. Egy próbacommit-üzenet a munkamenetben nem kap attribúciót.
- [ ] **Step 3:** A `docs` mappa törlése külön commitban (`#398: removed spec and plan`) a teljes ág átnézése után, a PR előtt. Push és PR csak a tulajdonos kérésére.
