import type { ModifierArguments, Options, State, detectOverflow } from '@popperjs/core';
import { fitToViewport, fitToViewportModifier } from './dropdown-popper';

describe('fitToViewport', () => {
  it('adds a modifier named bbFitToViewport', () => {
    const options = fitToViewport({});
    expect(options.modifiers?.map((m) => m.name)).toContain('bbFitToViewport');
  });

  it('keeps modifiers passed in', () => {
    const own = { name: 'offset', options: { offset: [0, 4] } };
    const options = fitToViewport({ placement: 'top', modifiers: [own] } as Partial<Options>);
    expect(options.placement).toBe('top');
    expect(options.modifiers?.[0]).toBe(own);
    expect(options.modifiers).toHaveLength(2);
  });

  function run(placement: string, overflow: { top: number; bottom: number }) {
    const state = {
      placement,
      rects: { popper: { height: 500, width: 200 } },
      modifiersData: { popperOffsets: { x: 0, y: 10 } },
      styles: { popper: {} as Record<string, string> },
    };
    const detect = (() => ({ ...overflow, left: 0, right: 0 })) as unknown as typeof detectOverflow;
    fitToViewportModifier(detect).fn!({
      state: state as unknown as State,
    } as ModifierArguments<object>);
    return state;
  }

  it('sets max-height to the space above for top placements and keeps the menu anchored', () => {
    const state = run('top-end', { top: 100, bottom: 100 });
    expect(state.styles.popper['maxHeight']).toBe('392px');
    expect(state.styles.popper['overflowY']).toBe('auto');
    expect(state.rects.popper.height).toBe(392);
    // Shrinking an upward menu moves its top edge down so it still touches its button.
    expect(state.modifiersData.popperOffsets.y).toBe(118);
  });

  it('sets max-height to the space below for bottom placements', () => {
    const state = run('bottom-start', { top: 40, bottom: 40 });
    expect(state.styles.popper['maxHeight']).toBe('452px');
    expect(state.modifiersData.popperOffsets.y).toBe(10);
  });

  it('leaves the height alone when there is room to spare', () => {
    const state = run('bottom', { top: -300, bottom: -100 });
    expect(state.styles.popper['maxHeight']).toBe('592px');
    expect(state.rects.popper.height).toBe(500);
  });

  /** `room` is the height that fits on each side of the button. */
  function runWithRoom(
    placement: string,
    height: number,
    room: { top: number; bottom: number },
    switched?: boolean,
  ) {
    const state = {
      placement,
      reset: false,
      rects: { popper: { height, width: 200 } },
      modifiersData: {
        popperOffsets: { x: 0, y: 10 },
        flip: { _skip: false },
        bbFitToViewport: { switched },
      },
      styles: { popper: {} as Record<string, string> },
    };
    const detect = ((s: State, options?: { placement?: string }) => {
      const side = (options?.placement ?? s.placement).startsWith('top') ? 'top' : 'bottom';
      return { top: 0, bottom: 0, left: 0, right: 0, [side]: height - room[side] };
    }) as unknown as typeof detectOverflow;
    fitToViewportModifier(detect).fn!({
      state: state as unknown as State,
    } as ModifierArguments<object>);
    return state;
  }

  it('switches to the roomier side when the menu fits on neither', () => {
    const state = runWithRoom('bottom-start', 400, { bottom: 60, top: 300 });
    expect(state.placement).toBe('top-start');
    expect(state.reset).toBe(true);
    expect(state.modifiersData.flip._skip).toBe(true);
  });

  it('stays on its side when the other side is not roomier', () => {
    const state = runWithRoom('bottom-start', 400, { bottom: 300, top: 60 });
    expect(state.placement).toBe('bottom-start');
    expect(state.reset).toBe(false);
    expect(state.styles.popper['maxHeight']).toBe('292px');
  });

  it('switches at most once per update', () => {
    const state = runWithRoom('bottom-start', 400, { bottom: 60, top: 300 }, true);
    expect(state.placement).toBe('bottom-start');
    expect(state.reset).toBe(false);
  });
});
