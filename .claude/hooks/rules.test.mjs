import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkRequest } from './lib/rules.mjs';
import { loadIssueTemplates, loadPrHeadings } from './lib/templates.mjs';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const ctx = {
  prHeadings: loadPrHeadings(repoRoot),
  issueTemplates: loadIssueTemplates(repoRoot),
};
const codes = (request) => checkRequest(request, ctx).map((v) => v.code);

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

test('reads the real templates', () => {
  assert.deepEqual(ctx.prHeadings, ['## Issue ID', '## Description']);
  assert.equal(ctx.issueTemplates.length, 5);
  const feature = ctx.issueTemplates.find((t) => t.labels.includes('feature'));
  assert.deepEqual(feature.fields, [
    { label: 'Description', required: true },
    { label: 'Use Case', required: false },
  ]);
});

test('accepts compliant requests, with LF and CRLF', () => {
  for (const request of [pr, issue]) {
    assert.deepEqual(codes(request), []);
    assert.deepEqual(codes({ ...request, body: request.body.replaceAll('\n', '\r\n') }), []);
  }
  assert.deepEqual(codes({ ...issue, labels: ['feature'], body: '### Description\n\nx' }), []);
});

test('rejects off-template pull requests', () => {
  assert.deepEqual(codes({ ...pr, body: `${pr.body}\n\n## Test plan` }), ['heading']);
  assert.deepEqual(codes({ ...pr, body: `${pr.body}\n\n#### Notes` }), ['heading']);
  assert.deepEqual(codes({ ...pr, body: `${pr.body}\n- [ ] run tests` }), ['checkbox']);
  assert.deepEqual(codes({ ...pr, body: `${pr.body}\n\`\`\`\n# x\n- [ ] y\n\`\`\`` }), []);
  assert.deepEqual(codes({ ...pr, body: pr.body.replace('Fixes #398', '398') }), ['fixes']);
  assert.deepEqual(codes({ ...pr, body: '## Issue ID\n\nFixes #398' }), ['required-field']);
  assert.deepEqual(codes({ ...pr, title: '#398: add skill' }), ['title-issue-id']);
  assert.deepEqual(codes({ ...pr, labels: ['chore'] }), ['pr-label']);
  assert.deepEqual(codes({ ...pr, title: 'x https://claude.ai/code/session_1' }), ['attribution']);
});

test('rejects off-template issues', () => {
  assert.deepEqual(codes({ ...issue, title: '[BUG]: crash' }), ['title-prefix']);
  assert.deepEqual(codes({ ...issue, labels: [] }), ['label']);
  assert.deepEqual(codes({ ...issue, labels: ['nope'] }), ['label']);
  assert.deepEqual(codes({ ...issue, body: 'Tidy.' }), ['required-field']);
  assert.deepEqual(codes({ ...issue, body: '## Technical Goal\n\nx' }), [
    'heading',
    'required-field',
  ]);
});

test('ignores attribution examples inside code blocks', () => {
  const example = '\n```\nCo-Authored-By: Claude <noreply@anthropic.com>\n```';
  assert.deepEqual(codes({ ...pr, body: pr.body + example }), []);
  // An unclosed fence is not a code block, so it cannot hide anything.
  const unclosed = '\n```\nCo-Authored-By: Claude <noreply@anthropic.com>\n## Test plan';
  assert.deepEqual(codes({ ...pr, body: pr.body + unclosed }), ['attribution', 'heading']);
});

test('an edit is checked only for the fields it passes', () => {
  const edit = { action: 'edit', labels: [] };
  assert.deepEqual(codes({ ...edit, kind: 'pr', title: 'New title' }), []);
  assert.deepEqual(codes({ ...edit, kind: 'issue', body: issue.body }), []);
  assert.deepEqual(
    codes({ ...edit, kind: 'issue', body: '### Technical Goal\n\nx\n\n### Use Case\n\ny' }),
    ['heading'],
  );
});
