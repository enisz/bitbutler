import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findAttribution } from './lib/attribution.mjs';

const cli = fileURLToPath(new URL('./check-commit-message.mjs', import.meta.url));

test('detects each attribution form', () => {
  const rejected = [
    ['https://claude.ai/code/session_01ABC', 'session-link'],
    ['🤖 Generated with [Claude Code](https://claude.com/claude-code)', 'generated-with'],
    ['Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>', 'co-author'],
    ['co-authored-by: Someone <x@anthropic.com>', 'co-author'],
    ['Claude-Session: abc', 'session-trailer'],
  ];
  for (const [text, rule] of rejected) {
    assert.deepEqual(findAttribution(`Title\r\n\r\n${text}`), [rule], text);
  }
});

test('accepts text that only talks about Claude', () => {
  const accepted = [
    'Add Claude Code skill',
    'Co-Authored-By: Jane Doe <jane@example.com>',
    'The hook rejects Co-Authored-By lines that name Claude.',
    'Docs: https://claude.com/claude-code',
  ];
  for (const text of accepted) assert.deepEqual(findAttribution(text), [], text);
});

test('accepts lines that only describe the footer', () => {
  for (const text of [
    '- "Generated with Claude Code" footers are rejected',
    '- `Generated with Claude Code` footers are rejected',
    'Generated with Claude Code footers are blocked by the hook.',
  ]) {
    assert.deepEqual(findAttribution(text), [], text);
  }
  for (const text of [
    'Generated with Claude Code',
    'Body\r\n\r\nGenerated with Claude Code\r\n',
    'Generated with Claude Code - https://claude.com/claude-code',
    'Generated with Claude Code (https://claude.com/claude-code)',
  ]) {
    assert.deepEqual(findAttribution(text), ['generated-with'], text);
  }
});

test('commit message CLI', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bb-msg-'));
  const status = (message) => {
    const file = join(dir, 'COMMIT_EDITMSG');
    writeFileSync(file, message);
    return spawnSync(process.execPath, [cli, file]).status;
  };
  const trailer = 'Co-Authored-By: Claude <noreply@anthropic.com>';
  assert.equal(status('#398: x'), 0);
  assert.equal(status(`#398: x\n\n${trailer}`), 1);
  assert.equal(status(`Merge branch 'x'\n\n${trailer}`), 1);
  assert.equal(
    status(`#398: x\n# ------------------------ >8 ------------------------\n${trailer}`),
    0,
  );
});
