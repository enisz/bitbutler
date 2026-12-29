export interface HighlightPart {
  text: string;
  match: boolean;
}

/** Splits `text` at each occurrence of `query`, ignoring case; one unmarked part without any. */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const wanted = query.trim();
  if (!text) return [];
  if (!wanted) return [{ text, match: false }];

  // A regular expression and not toLowerCase(), which can change the length of a text ("İ").
  const pattern = new RegExp(`(${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text
    .split(pattern)
    .map((part, index) => ({ text: part, match: index % 2 === 1 }))
    .filter((part) => part.text);
}
