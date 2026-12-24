import { type Modifier, type Options, type Placement, detectOverflow } from '@popperjs/core';

const MARGIN = 8;

const opposite = (placement: Placement): Placement =>
  (placement.startsWith('top')
    ? placement.replace('top', 'bottom')
    : placement.replace('bottom', 'top')) as Placement;

/**
 * Limits a menu's height to the room on the side it opens, so it scrolls instead of overflowing.
 * A menu that fits on neither side opens on the roomier one.
 */
export function fitToViewportModifier(
  detect: typeof detectOverflow = detectOverflow,
): Partial<Modifier<'bbFitToViewport', object>> {
  return {
    name: 'bbFitToViewport',
    enabled: true,
    phase: 'main',
    requires: ['flip'],
    fn({ state }) {
      const height = state.rects.popper.height;
      const room = (placement: Placement) =>
        height -
        detect(state, { placement })[placement.startsWith('top') ? 'top' : 'bottom'] -
        MARGIN;
      const available = Math.max(0, room(state.placement));

      // `flip` keeps the preferred side when neither fits, however little room that one has.
      const data = state.modifiersData['bbFitToViewport'];
      if (/^(top|bottom)/.test(state.placement) && !data?.['switched'] && available < height) {
        const other = opposite(state.placement);
        if (room(other) > available) {
          data['switched'] = true;
          state.placement = other;
          state.modifiersData['flip']!['_skip'] = true;
          state.reset = true;
          return;
        }
      }

      const upward = state.placement.startsWith('top');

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
