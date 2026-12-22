import { type Modifier, type Options, detectOverflow } from '@popperjs/core';

const MARGIN = 8;

/** Limits a menu's height to the room on the side it opens, so it scrolls instead of overflowing. */
export function fitToViewportModifier(
  detect: typeof detectOverflow = detectOverflow,
): Partial<Modifier<'bbFitToViewport', object>> {
  return {
    name: 'bbFitToViewport',
    enabled: true,
    phase: 'main',
    requires: ['flip'],
    fn({ state }) {
      const upward = state.placement.startsWith('top');
      const overflow = detect(state);
      const height = state.rects.popper.height;
      const available = Math.max(0, height - overflow[upward ? 'top' : 'bottom'] - MARGIN);

      state.styles['popper'] = {
        ...state.styles['popper'],
        maxHeight: `${available}px`,
        overflowY: 'auto',
      };

      if (height > available) {
        // Popper positions from the measured height: correct it before it writes the styles.
        state.rects.popper.height = available;
        const offsets = state.modifiersData.popperOffsets;
        if (upward && offsets) offsets.y += height - available;
      }
    },
  };
}

/** `ngbDropdown [popperOptions]` transformer. */
export function fitToViewport(options: Partial<Options>): Partial<Options> {
  return { ...options, modifiers: [...(options.modifiers ?? []), fitToViewportModifier()] };
}
