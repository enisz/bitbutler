/** Whether a dialog is open on top of this element, so that Escape is not for the element. */
export function isBehindDialog(element: Element): boolean {
  const top = [...document.querySelectorAll('ngb-modal-window')].at(-1);
  return top !== undefined && !top.contains(element);
}
