// The single definition of what counts as Claude attribution, shared by both hooks.
// Trailer and footer patterns are anchored to the line start, so text that merely
// talks about Claude or about these lines is not matched.
const PATTERNS = [
  ['session-link', /https?:\/\/claude\.ai\/(?:code\/session_|chat\/|share\/)/i],
  // The footer itself: optional emoji or symbols in front, then a link or the end of the line.
  // A quoted or bulleted line that describes the footer does not match.
  [
    'generated-with',
    /^[ \t\p{Extended_Pictographic}️>*_~]*generated with (?:\[claude code\]|claude code[ \t.]*$)/imu,
  ],
  ['co-author', /^[ \t]*co-authored-by:.*(?:\bclaude\b|@anthropic\.com)/im],
  ['session-trailer', /^[ \t]*claude-session:/im],
];

export function findAttribution(text) {
  return PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([rule]) => rule);
}
