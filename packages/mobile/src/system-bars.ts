import type { SystemBarType, SystemBars, SystemBarsStyle } from '@capacitor/core';

const THEME = 'data-bs-theme';

/**
 * Keeps the icons in the status bar readable on the background of the theme. The navigation bar
 * keeps the light ones of `capacitor.config.json`: its buttons are on black (`MainActivity.java`).
 */
export function followTheme(
  root: HTMLElement,
  bars: Pick<typeof SystemBars, 'setStyle'>,
): () => void {
  let current: string | undefined;

  function apply(): void {
    // The values of the plugin's enums, which only exist where the plugin does.
    const style = root.getAttribute(THEME) === 'light' ? 'LIGHT' : 'DARK';
    if (style === current) return;
    current = style;
    const options = { style: style as SystemBarsStyle, bar: 'StatusBar' as SystemBarType };
    bars.setStyle(options).catch((error: unknown) => {
      console.error('[BitButler][mobile] Could not set the style of the status bar.', error);
    });
  }

  apply();
  const observer = new MutationObserver(apply);
  observer.observe(root, { attributes: true, attributeFilter: [THEME] });
  return () => observer.disconnect();
}
