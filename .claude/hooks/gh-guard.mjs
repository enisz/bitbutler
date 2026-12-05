// Claude Code PreToolUse hook: blocks issues and pull requests that break the project
// conventions. It catches accidental deviations; it is not a security boundary.
// Exit code 0 allows the tool call, 2 blocks it and shows stderr to Claude.
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGhCommands } from './lib/parse.mjs';
import { checkRequest } from './lib/rules.mjs';
import { loadIssueTemplates, loadPrHeadings } from './lib/templates.mjs';

const MCP_WRITE_TOOL =
  /^mcp__.*github.*__(?:create_issue|update_issue|issue_write|create_pull_request|update_pull_request)$/i;

// Resolves a path the way the shell would: "~", and "/c/..." from Git Bash on Windows.
function toPath(base, path) {
  let local = path.replace(/^~(?=$|[\\/])/, homedir());
  if (process.platform === 'win32') {
    local = local.replace(/^\/([A-Za-z])(?=\/|$)/, '$1:');
    if (/^[A-Za-z]:$/.test(local)) local += '/';
  }
  return resolve(base, local);
}

function readBody(request, cwd) {
  if (request.cwdChanges.includes(null)) {
    throw new Error('Use a literal path with "cd" before gh.');
  }
  const directory = request.cwdChanges.reduce(toPath, cwd);
  const path = toPath(directory, request.bodyFile);
  try {
    // PowerShell 5.1 writes UTF-8 with a BOM, which would hide the first heading.
    return readFileSync(path, 'utf8').replace(/^﻿/, '');
  } catch {
    throw new Error(
      `Cannot read the body file ${path}. Create it in a separate call first, ` +
        'and pass a literal path (on Windows, C:/... or /c/...).',
    );
  }
}

export function evaluate(hookInput, repoRoot) {
  const { tool_name: toolName, tool_input: toolInput, cwd } = hookInput;

  if (MCP_WRITE_TOOL.test(toolName)) {
    return {
      allow: false,
      reasons: ['Create and edit issues and PRs with gh (see the bb-issue-pr skill).'],
    };
  }
  if (toolName !== 'Bash' && toolName !== 'PowerShell') return { allow: true, reasons: [] };

  const shell = toolName === 'PowerShell' ? 'powershell' : 'bash';
  const { requests, errors } = parseGhCommands(String(toolInput?.command ?? ''), shell);
  const reasons = errors.map((error) => error.message);

  // Read the body only for a command that is otherwise checkable.
  if (reasons.length === 0 && requests.length > 0) {
    const context = {
      prHeadings: loadPrHeadings(repoRoot),
      issueTemplates: loadIssueTemplates(repoRoot),
    };
    for (const request of requests) {
      try {
        const body = request.bodyFile === undefined ? undefined : readBody(request, cwd);
        reasons.push(...checkRequest({ ...request, body }, context).map((v) => v.message));
      } catch (error) {
        reasons.push(error.message);
      }
    }
  }
  return { allow: reasons.length === 0, reasons };
}

function main() {
  const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
  const input = readFileSync(0, 'utf8');
  let result;
  try {
    result = evaluate(JSON.parse(input), repoRoot);
  } catch (error) {
    // Fail closed only for what this hook is meant to check, so it cannot block other work.
    // Raw JSON escapes a newline as "\n", which would hide a "gh" at the start of a line.
    const text = input.replace(/\\[nrt]/g, ' ');
    if (!/\bgh\b/.test(text) || !/\b(?:pr|issue)\b/.test(text)) return;
    result = { allow: false, reasons: [`The convention check failed: ${error.message}`] };
  }
  if (result.allow) return;
  console.error('Blocked by the project convention check (.claude/hooks/gh-guard.mjs):');
  for (const reason of result.reasons) console.error(`- ${reason}`);
  process.exitCode = 2;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
