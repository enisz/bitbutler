// Reads the rules that come from the GitHub templates, so they are not duplicated here.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const unquote = (value) => value.trim().replace(/^(['"])(.*)\1$/, '$2');

export function loadPrHeadings(repoRoot) {
  return read(join(repoRoot, '.github', 'pull_request_template.md'))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^#{1,6}\s/.test(line));
}

// A line-based reader for the few issue form keys we need, to avoid a YAML dependency.
function parseIssueForm(file, text) {
  const labels = /^labels:\s*\[(.*)\]\s*$/m.exec(text);
  const fields = [];
  const body = text.slice(text.search(/^body:/m));
  for (const block of body.split(/^ {2}- type:/m).slice(1)) {
    const label = /^ {6}label:\s*(.+)$/m.exec(block);
    if (!label) continue;
    fields.push({ label: unquote(label[1]), required: /^\s+required:\s*true\s*$/m.test(block) });
  }
  return {
    file,
    labels: labels ? labels[1].split(',').map(unquote).filter(Boolean) : [],
    fields,
  };
}

export function loadIssueTemplates(repoRoot) {
  const dir = join(repoRoot, '.github', 'ISSUE_TEMPLATE');
  return readdirSync(dir)
    .filter((file) => /\.ya?ml$/.test(file) && !/^config\.ya?ml$/.test(file))
    .map((file) => parseIssueForm(file, read(join(dir, file))));
}
