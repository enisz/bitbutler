// The rules an issue or pull request must satisfy. Only the fields present in the request
// are checked, so an edit is judged by what it changes.
import { findAttribution } from './attribution.mjs';

// Drops fenced code blocks: a "# comment" or "- [ ]" inside one is not markdown structure.
// A fence that is never closed hides nothing, so its lines are kept.
function withoutCodeBlocks(body) {
  const kept = [];
  let fence = null;
  let pending = [];
  for (const line of body.split(/\r?\n/)) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) {
        fence = null;
        pending = [];
      } else pending.push(line);
    } else if (marker) {
      fence = marker;
      pending = [];
    } else kept.push(line);
  }
  return kept.concat(pending);
}

const headingsOf = (lines) =>
  lines.filter((line) => /^ {0,3}#{1,6}\s/.test(line)).map((line) => line.trim());

const issueHeading = (field) => `### ${field.label}`;

// The templates an issue request can belong to: by label, otherwise by the headings used.
function candidateTemplates(request, headings, templates) {
  const byLabel = templates.filter((t) => t.labels.some((l) => request.labels.includes(l)));
  if (request.action === 'create') return byLabel;
  const fitting = templates.filter((t) => {
    const allowed = t.fields.map(issueHeading);
    return headings.every((h) => allowed.includes(h));
  });
  return fitting.length > 0 ? fitting : templates;
}

export function checkRequest(request, { prHeadings, issueTemplates }) {
  const violations = [];
  const add = (code, message) => violations.push({ code, message });
  const { kind, action, title, body, labels } = request;
  const isPr = kind === 'pr';

  const lines = body === undefined ? [] : withoutCodeBlocks(body);

  // An example inside a code block is not attribution, so only the text outside is checked.
  const attribution = findAttribution(`${title ?? ''}\n${lines.join('\n')}`);
  if (attribution.length > 0) {
    add('attribution', `Remove the Claude attribution (${attribution.join(', ')}).`);
  }

  if (title !== undefined) {
    if (isPr && /#\d+/.test(title)) {
      add(
        'title-issue-id',
        'Remove the issue ID from the PR title; put "Fixes #<id>" in the body.',
      );
    }
    if (!isPr && /^\s*\[[^\]]*\]\s*:?/.test(title)) {
      add('title-prefix', 'Remove the [TYPE] prefix from the issue title; the label carries it.');
    }
  }

  if (isPr && labels.length > 0) {
    add(
      'pr-label',
      'Do not add or remove PR labels by hand; a workflow syncs them from the issue.',
    );
  }

  const headings = headingsOf(lines);
  const templates = isPr ? [] : candidateTemplates(request, headings, issueTemplates);

  if (!isPr && action === 'create' && templates.length === 0) {
    const known = issueTemplates.flatMap((t) => t.labels).join(', ');
    add('label', `Pass --label with the label of the matching issue template (${known}).`);
    return violations;
  }

  if (body === undefined) return violations;

  if (lines.some((line) => /^\s*(?:[-*+]|\d+[.)])\s+\[[ xX]?\]/.test(line))) {
    add('checkbox', 'Remove the checklist; do not add checkboxes or test steps.');
  }

  // For an issue, the best candidate is the template that leaves the fewest unknown headings.
  const allowedSets = isPr ? [prHeadings] : templates.map((t) => t.fields.map(issueHeading));
  const unknownFor = (allowed) => headings.filter((h) => !allowed.includes(h));
  const best = allowedSets.reduce((a, b) => (unknownFor(b).length < unknownFor(a).length ? b : a));
  const unknown = unknownFor(best);
  if (unknown.length > 0) {
    add(
      'heading',
      `Use only the template headings (${best.join(', ')}). Remove: ${unknown.join(', ')}.`,
    );
  }

  const requiredFields = () =>
    templates[allowedSets.indexOf(best)].fields.filter((f) => f.required).map(issueHeading);
  // A body-only issue edit does not name its type, so required fields are checked on create.
  let required = [];
  if (isPr) required = prHeadings;
  else if (action === 'create') required = requiredFields();
  const missing = required.filter((h) => !headings.includes(h));
  if (missing.length > 0) {
    add('required-field', `Add the required template headings: ${missing.join(', ')}.`);
  }

  if (isPr && !/\bfixes\s+#\d+/i.test(lines.join('\n'))) {
    add('fixes', 'The body must contain "Fixes #<issue id>".');
  }

  return violations;
}
