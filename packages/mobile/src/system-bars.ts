import type { SystemBars, SystemBarsStyle } from '@capacitor/core';

const THEME = 'data-bs-theme';

/** Keeps the icons in the status and navigation bar readable on the background of the theme. */
export function followTheme(
  root: HTMLElement,
  bars: Pick<typeof SystemBars, 'setStyle'>,
): () => void {
  let current: string | undefined;

  function apply(): void {
    // The value of the plugin's enum, which only exists where the plugin does.
    const style = root.getAttribute(THEME) === 'light' ? 'LIGHT' : 'DARK';
    if (style === current) return;
    current = style;
    bars.setStyle({ style: style as SystemBarsStyle }).catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not set the style of the system bars.', error);
    });
  }

  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: [THEME] });
  return () => observer.disconnect();
}
