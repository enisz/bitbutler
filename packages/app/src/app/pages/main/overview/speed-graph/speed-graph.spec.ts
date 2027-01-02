import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HISTORY_MS, SpeedSample } from '../../../../utils/speed-history';
import { SpeedGraph } from './speed-graph';

const MB = 1024 ** 2;
const END = 10 * HISTORY_MS;
const before = (seconds: number, down: number, up: number): SpeedSample => ({
  at: END - seconds * 1000,
  down: down * MB,
  up: up * MB,
  interval: 2000,
});

describe('SpeedGraph', () => {
  let fixture: ComponentFixture<SpeedGraph>;
  const q = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const id = (name: string) => q(`[data-testid="${name}"]`);
  const set = (name: string, value: unknown) => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  /** At so many seconds before the last poll. */
  const pointer = (type: string, seconds: number, pointerType = 'mouse') => {
    const event = new MouseEvent(type, { clientX: 300 - seconds });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    id('graph-plot').dispatchEvent(event);
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(SpeedGraph);
    fixture.componentRef.setInput('samples', [
      before(62, 1, 4),
      before(60, 2, 5),
      before(2, 3, 8),
      before(0, 2, 6),
    ]);
    fixture.detectChanges();
    vi.spyOn(id('graph-plot'), 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 300,
    } as DOMRect);
  });

  it('leaves a gap in the lines and shows the peaks', () => {
    const line = q('.bb-graph__line.bb-graph__down').getAttribute('d')!;
    expect(line.match(/M/g)).toHaveLength(2);
    expect(line).toContain('100.00 ');
    expect(id('graph-peaks').textContent).toContain('3 MB/s');
    expect(id('graph-peaks').textContent).toContain('8 MB/s');
  });

  it('draws a limit unless it is far above the speeds', () => {
    expect(id('graph-limit-up')).toBeNull();
    set('upLimit', 10 * MB);
    set('downLimit', 100 * MB);
    expect(id('graph-limit-up')).not.toBeNull();
    expect(id('graph-limit-down')).toBeNull();
  });

  it('tells the values under the mouse, and follows when the graph moves', () => {
    pointer('pointermove', 2);
    expect(id('graph-readout').textContent).toContain('↓ 3 MB/s');
    expect(id('graph-readout').textContent).toContain('↑ 8 MB/s');

    set('samples', [before(0, 2, 6), { ...before(-2, 1, 7) }]);
    expect(id('graph-readout').textContent).toContain('↓ 2 MB/s');

    pointer('pointerup', 2);
    expect(id('graph-readout')).not.toBeNull();
    pointer('pointerleave', 2);
    expect(id('graph-cursor')).toBeNull();
  });

  it('has no values in a gap', () => {
    pointer('pointermove', 30);
    expect(id('graph-cursor')).not.toBeNull();
    expect(id('graph-readout')).toBeNull();
  });

  it('goes away when the finger is lifted', () => {
    pointer('pointerdown', 60, 'touch');
    expect(id('graph-readout')).not.toBeNull();
    pointer('pointerup', 60, 'touch');
    expect(id('graph-readout')).toBeNull();
  });

  it('is empty without samples', () => {
    set('samples', []);
    pointer('pointermove', 10);
    expect(id('graph-cursor')).toBeNull();
  });
});
