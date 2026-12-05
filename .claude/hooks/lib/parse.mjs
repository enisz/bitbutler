// Finds the `gh pr|issue create|edit` calls in a Bash or PowerShell command line.
// This is not a full shell parser: it knows enough about quoting, separators, heredocs and
// substitutions to tell a command apart from text that merely mentions one.

// Splits the command into segments (simple commands) in execution order. A word is
// `{ value, dynamic }`; dynamic means the shell computes part of it at run time.
function tokenize(command, shell) {
  const isBash = shell === 'bash';
  const escape = isBash ? '\\' : '`';
  const segments = [];
  const heredocs = [];
  let unterminated = false;
  let i = 0;

  // Reads until `closer` (")" or "`" of a substitution) or the end of the input.
  function readList(closer) {
    let words = [];
    let word = null;
    let redirectTarget = false;

    const append = (text, dynamic = false) => {
      word ??= { value: '', dynamic: false };
      word.value += text;
      word.dynamic ||= dynamic;
    };
    const endWord = () => {
      if (word && !redirectTarget) words.push(word);
      if (word) redirectTarget = false;
      word = null;
    };
    const endSegment = () => {
      endWord();
      redirectTarget = false;
      if (words.length > 0) segments.push(words);
      words = [];
    };
    const substitution = (end) => {
      append('$()', true);
      readList(end);
    };
    const startsVariable = () => command[i] === '$' && /[A-Za-z_{(?0-9]/.test(command[i + 1] ?? '');

    const readSingleQuoted = () => {
      append('');
      for (i += 1; i < command.length; i++) {
        if (command[i] !== "'") append(command[i]);
        else if (!isBash && command[i + 1] === "'") append(command[i++]);
        else return void i++;
      }
      unterminated = true;
    };

    const readDoubleQuoted = () => {
      append('');
      i += 1;
      while (i < command.length) {
        const c = command[i];
        const next = command[i + 1] ?? '';
        if (c === '"') {
          if (!isBash && next === '"') {
            append('"');
            i += 2;
            continue;
          }
          i += 1;
          return;
        }
        if (c === escape && (isBash ? '$`"\\\n'.includes(next) : next !== '')) {
          if (next !== '\n') append(next);
          i += 2;
        } else if (c === '$' && next === '(') {
          i += 2;
          substitution(')');
        } else if (isBash && c === '`') {
          i += 1;
          substitution('`');
        } else {
          append(c, startsVariable());
          i += 1;
        }
      }
      unterminated = true;
    };

    const skipHeredocBodies = () => {
      for (const delimiter of heredocs.splice(0)) {
        while (i < command.length) {
          let end = command.indexOf('\n', i);
          if (end === -1) end = command.length;
          const line = command.slice(i, end).replace(/\r$/, '').replace(/^\t+/, '');
          i = end + 1;
          if (line === delimiter) break;
        }
      }
    };

    while (i < command.length) {
      const c = command[i];
      const next = command[i + 1] ?? '';
      const hereString = !isBash && c === '@' && (next === '"' || next === "'");

      if (c === closer) {
        i += 1;
        endSegment();
        return;
      }
      if (hereString) {
        const end = command.indexOf(`\n${next}@`, i + 2);
        if (end === -1) {
          unterminated = true;
          i = command.length;
        } else {
          append(command.slice(i + 2, end).replace(/^\r?\n/, ''), next === '"');
          i = end + 3;
        }
      } else if (c === "'") {
        readSingleQuoted();
      } else if (c === '"') {
        readDoubleQuoted();
      } else if (c === escape) {
        if (next === '\r' && command[i + 2] === '\n') i += 3;
        else {
          if (next !== '\n') append(next);
          i += 2;
        }
      } else if (c === '$' && next === '(') {
        i += 2;
        substitution(')');
      } else if (isBash && c === '`') {
        i += 1;
        substitution('`');
      } else if (c === '#' && !word) {
        while (i < command.length && command[i] !== '\n') i += 1;
      } else if (c === '\n') {
        endSegment();
        i += 1;
        skipHeredocBodies();
      } else if (/\s/.test(c)) {
        endWord();
        i += 1;
      } else if (isBash && c === '<' && next === '<' && command[i + 2] !== '<') {
        endWord();
        const match = /^<<-?[ \t]*(?:'([^']*)'|"([^"]*)"|\\?([^\s;&|<>()]+))/.exec(
          command.slice(i),
        );
        if (match) heredocs.push(match[1] ?? match[2] ?? match[3]);
        i += match ? match[0].length : 2;
      } else if (c === '<' || c === '>') {
        // A file descriptor number before the operator is not an argument.
        if (word && /^\d+$/.test(word.value)) word = null;
        endWord();
        const operator = /^[<>]+(?:&\d*-?)?/.exec(command.slice(i))[0];
        redirectTarget = !/&\d|&-/.test(operator);
        i += operator.length;
      } else if (';|&()'.includes(c)) {
        // PowerShell's call operator is a leading "&", which just ends an empty segment.
        endSegment();
        i += 1;
      } else {
        append(c, startsVariable());
        i += 1;
      }
    }
    endSegment();
    if (closer) unterminated = true;
  }

  readList(null);
  return { segments, unterminated };
}

const PREFIX_WORDS = new Set(['then', 'do', 'else', 'elif', 'if', 'while', '{', '!', 'time']);
const WRAPPERS = new Set(['command', 'env', 'exec']);

// Removes what may stand in front of the program name: keywords and assignments.
function stripPrefix(words) {
  let start = 0;
  while (start < words.length) {
    const value = words[start].value;
    if (PREFIX_WORDS.has(value) || WRAPPERS.has(value)) start += 1;
    else if (/^[A-Za-z_]\w*=/.test(value)) start += 1;
    else if (/^\$[\w:]+$/.test(value) && words[start + 1]?.value === '=') start += 2;
    else break;
  }
  return words.slice(start);
}

const isGh = (value) => /^(?:.*[\\/])?gh(?:\.exe)?$/i.test(value);
const isCd = (value) => /^(?:cd|set-location|sl|pushd)$/i.test(value);
const VERBS = { create: 'create', new: 'create', edit: 'edit' };

// The `gh` call in a segment, if it is one of the checked ones.
function matchGh(words) {
  if (words.length === 0 || !isGh(words[0].value)) return null;
  const positional = [];
  let index = 1;
  for (; index < words.length && positional.length < 2; index++) {
    const { value } = words[index];
    if (value === '-R' || value === '--repo') index += 1;
    else if (!value.startsWith('-')) positional.push(value);
  }
  const [kind, verb] = positional;
  if ((kind !== 'pr' && kind !== 'issue') || !Object.hasOwn(VERBS, verb)) return null;
  return { kind, action: VERBS[verb], args: words.slice(index) };
}

const SHORT_FLAGS = { t: '--title', F: '--body-file', l: '--label', b: '--body', T: '--template' };
const SHORT_SWITCHES = { f: '--fill', w: '--web', e: '--editor' };
const VALUE_FLAGS = new Set([...Object.values(SHORT_FLAGS), '--add-label', '--remove-label']);
const FORBIDDEN = {
  '--body': 'Inline --body cannot be checked reliably. Write the text to a file, use --body-file.',
  '--fill': '--fill builds the text from commits. Pass --title and --body-file.',
  '--fill-first': '--fill builds the text from commits. Pass --title and --body-file.',
  '--fill-verbose': '--fill builds the text from commits. Pass --title and --body-file.',
  '--web': '--web cannot be checked. Pass --title and --body-file.',
  '--editor': '--editor cannot be checked. Pass --title and --body-file.',
  '--template': '--template cannot be checked. Pass --body-file.',
  '--recover': '--recover cannot be checked. Pass --title and --body-file.',
};

// Normalizes `--flag value`, `--flag=value`, `-f value` and `-fvalue`.
function* flagsOf(args) {
  for (let index = 0; index < args.length; index++) {
    const { value, dynamic } = args[index];
    let name = null;
    let attached = null;
    if (value.startsWith('--')) {
      const equals = value.indexOf('=');
      name = equals === -1 ? value : value.slice(0, equals);
      if (equals !== -1) attached = value.slice(equals + 1);
    } else if (/^-[A-Za-z]/.test(value)) {
      const letter = value[1];
      name = SHORT_FLAGS[letter] ?? SHORT_SWITCHES[letter] ?? `-${letter}`;
      if (SHORT_FLAGS[letter] && value.length > 2) attached = value.slice(2).replace(/^=/, '');
    }
    if (!name) continue;
    if (!VALUE_FLAGS.has(name)) yield { name };
    else if (attached !== null) yield { name, value: attached, dynamic };
    else {
      const following = args[++index];
      yield { name, value: following?.value ?? '', dynamic: following?.dynamic ?? false };
    }
  }
}

export function parseGhCommands(command, shell) {
  const { segments, unterminated } = tokenize(command, shell);
  const requests = [];
  const errors = [];
  const addError = (code, message) => errors.push({ code, message });
  const cwdChanges = [];
  let onlyCdSoFar = true;

  for (const segment of segments) {
    const words = stripPrefix(segment);
    const gh = matchGh(words);
    if (!gh) {
      if (words.length > 1 && isCd(words[0].value)) {
        const target = words.filter((w, n) => n > 0 && !w.value.startsWith('-')).at(-1);
        if (target) cwdChanges.push(target.dynamic ? null : target.value);
      } else if (words.length > 0) onlyCdSoFar = false;
      continue;
    }

    const flags = [...flagsOf(gh.args)];
    if (flags.some((f) => f.name === '--help' || f.name === '-h')) continue;

    if (!onlyCdSoFar) {
      addError(
        'preceding-command',
        'Run gh in its own call; only "cd" may come before it. Create the body file first.',
      );
    }
    onlyCdSoFar = false;

    const request = { kind: gh.kind, action: gh.action, labels: [], cwdChanges: [...cwdChanges] };
    for (const flag of flags) {
      if (Object.hasOwn(FORBIDDEN, flag.name)) addError('forbidden-flag', FORBIDDEN[flag.name]);
      else if (flag.name === '--title' || flag.name === '--body-file') {
        if (flag.dynamic) {
          addError('dynamic', `Pass ${flag.name} as a literal value, without variables.`);
        }
        request[flag.name === '--title' ? 'title' : 'bodyFile'] = flag.value;
      } else if (flag.name.endsWith('label') && VALUE_FLAGS.has(flag.name)) {
        request.labels.push(
          ...flag.value
            .split(',')
            .map((l) => l.trim())
            .filter(Boolean),
        );
      }
    }
    if (request.bodyFile === '-') {
      addError('forbidden-flag', 'Standard input cannot be checked. Pass --body-file <path>.');
    }
    if (request.action === 'create' && request.bodyFile === undefined) {
      addError('missing-body-file', 'Pass the text with --body-file <path>.');
    }
    if (request.action === 'create' && request.title === undefined) {
      addError('missing-title', 'Pass --title.');
    }
    requests.push(request);
  }

  const mentionsChecked = /\bgh(?:\.exe)?\b[\s\S]*\b(?:pr|issue)\b[\s\S]*\b(?:create|new|edit)\b/;
  if (unterminated && mentionsChecked.test(command)) {
    addError('unparseable', 'The command has an unterminated quote or substitution.');
  }
  return { requests, errors };
}
