// Git commit-msg check: rejects Claude attribution in a commit message.
import { readFileSync } from 'node:fs';
import { findAttribution } from './lib/attribution.mjs';

// Git drops everything below the scissors line and the "# ..." comment lines.
// "#123: subject" is not a comment, because no space follows the hash.
const message = readFileSync(process.argv[2], 'utf8')
  .split(/^# -+ >8 -+/m)[0]
  .replace(/^#(?:[ \t].*)?$/gm, '');

const found = findAttribution(message);
if (found.length > 0) {
  console.error(`Commit rejected: the message contains Claude attribution (${found.join(', ')}).`);
  console.error('Remove those lines and commit again.');
  process.exit(1);
}
