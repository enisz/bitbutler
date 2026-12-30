/** Dragging over a text to select a part of it ends in a click, which must not act on it all. */
export function isSelectingText(): boolean {
  return !!window.getSelection()?.toString();
}
