// The order of a modal footer's buttons: Cancel (or Close) first, the main action last, where the
// thumb rests on a phone. Tab from a focused Cancel then lands on the action.
export type FooterButton = 'cancel' | 'action';

export function footerOrder(root: HTMLElement): FooterButton[] {
  return [...root.querySelectorAll<HTMLButtonElement>('.modal-footer button')].map((button) =>
    button.classList.contains('btn-outline-secondary') ? 'cancel' : 'action',
  );
}
