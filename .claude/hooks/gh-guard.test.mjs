import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluate } from './gh-guard.mjs';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const cli = fileURLToPath(new URL('./gh-guard.mjs', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'bb-gh-'));
writeFileSync(join(tmp, 'ok body.md'), '### Technical Goal\n\nTidy.\n');
writeFileSync(join(tmp, 'bad.md'), '### Technical Goal\n\n- [ ] test it\n');

const run = (command, tool_name = 'Bash') =>
  evaluate({ tool_name, tool_input: { command }, cwd: tmp }, repoRoot).allow;
const ok = 'gh issue create --title "Tidy" --label maintenance --body-file "ok body.md"';

test('checks the body file from both shells', () => {
  for (const shell of ['Bash', 'PowerShell']) {
    assert.equal(run(ok, shell), true, shell);
    assert.equal(run(ok.replace('"ok body.md"', 'bad.md'), shell), false, shell);
  }
});

test('allows compliant and unrelated commands', () => {
  for (const command of [
    `cd "${tmp}" && ${ok}`,
    'gh issue create -t Tidy -l maintenance -F"ok body.md"',
    'gh issue create --title=Tidy --label=maintenance --body-file="ok body.md" 2>&1 | tail -1',
    'gh issue create \\\n  --title Tidy \\\n  --label maintenance \\\n  --body-file "ok body.md"',
    'gh pr view 1',
    'gh pr create --help',
    'gh issue edit 1 --add-label bug',
    'npm test',
    'git commit -m "#1: document gh pr create"',
    "cat > notes.md <<'EOF'\ngh pr create --body x\nEOF",
    "git commit -F - <<'EOF'\n#1: it's about gh pr create\nEOF",
    'ls # gh pr create --fill',
  ]) {
    assert.equal(run(command), true, command);
  }
  assert.equal(run("$text = @'\ngh pr create --fill\n'@\nWrite-Output $text", 'PowerShell'), true);
});

test('reads a body file that starts with a BOM', () => {
  writeFileSync(join(tmp, 'bom.md'), '﻿### Technical Goal\r\n\r\nTidy.\r\n');
  assert.equal(run(ok.replace('"ok body.md"', 'bom.md')), true);
});

test('rejects what it cannot verify', () => {
  for (const command of [
    'gh issue create --title Tidy --label maintenance --body "x"',
    'gh issue create --title Tidy --label maintenance',
    'gh issue create --label maintenance --body-file "ok body.md"',
    'gh pr create --fill',
    'gh pr create --web',
    'gh pr create --title X --body-file -',
    'gh issue create --title Tidy --label maintenance --body-file missing.md',
    'gh issue create --title Tidy --label maintenance --body-file "$f"',
    'gh issue create --title "$t" --label maintenance --body-file "ok body.md"',
    `echo x > "ok body.md" && ${ok}`,
    `cat > "ok body.md" <<'EOF'\nx\nEOF\n${ok}`,
    'url=$(gh pr create --fill)',
    'echo "$(gh pr create --fill)"',
    'if true; then gh pr create --fill; fi',
    'gh -R a/b pr edit 1 --add-label chore',
    'gh pr edit 1 --body x',
    'gh issue create --title "Tidy',
  ]) {
    assert.equal(run(command), false, command);
  }
  assert.equal(run('& gh.exe pr create --fill', 'PowerShell'), false);
  assert.equal(run('$url = gh pr create --fill', 'PowerShell'), false);
});

test('gives a reason with every rejection', () => {
  const result = evaluate(
    { tool_name: 'Bash', tool_input: { command: 'gh pr create --fill' }, cwd: tmp },
    repoRoot,
  );
  assert.ok(result.reasons.length > 0);
});

test('rejects the GitHub MCP write tools only', () => {
  const allow = (name) =>
    evaluate(
      { tool_name: `mcp__plugin_github_github__${name}`, tool_input: {}, cwd: tmp },
      repoRoot,
    ).allow;
  for (const name of ['create_pull_request', 'update_pull_request', 'issue_write']) {
    assert.equal(allow(name), false, name);
  }
  assert.equal(allow('list_issues'), true);
});

test('reads a Git Bash style path on Windows', { skip: process.platform !== 'win32' }, () => {
  const posix = tmp.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replaceAll('\\', '/');
  assert.equal(run(ok.replace('ok body.md', `${posix}/ok body.md`)), true);
  assert.equal(run(`cd ${posix} && ${ok}`), true);
});

test('CLI exit codes', () => {
  const spawn = (command) =>
    spawnSync(process.execPath, [cli], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: tmp }),
      encoding: 'utf8',
    });
  assert.equal(spawn(ok).status, 0);
  const denied = spawn('gh pr create --fill');
  assert.equal(denied.status, 2);
  assert.notEqual(denied.stderr.trim(), '');
  const broken = (input) => spawnSync(process.execPath, [cli], { input }).status;
  assert.equal(broken('not json: gh pr create'), 2);
  assert.equal(broken('{"tool_input":{"command":"cd x\\ngh pr create --fill"'), 2);
  assert.equal(broken('not json: npm test'), 0);
});
