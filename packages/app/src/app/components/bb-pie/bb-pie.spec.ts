import { ComponentFixture, TestBed } from '@angular/core/testing';
import { faFile, faFileVideo } from '@fortawesome/free-solid-svg-icons';
import { BbPie } from './bb-pie';

describe('BbPie', () => {
  let fixture: ComponentFixture<BbPie>;

  const all = (selector: string): Element[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const texts = (selector: string) => all(selector).map((e) => e.textContent!.trim());
  const show = (values: number[]) => {
    fixture.componentRef.setInput(
      'rows',
      values.map((value, i) => ({
        key: `k${i}`,
        label: `L${i}`,
        value,
        text: `${value} B`,
        color: 'red',
        icon: i === 0 ? faFileVideo : faFile,
      })),
    );
    fixture.componentRef.setInput('total', 'sum');
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(BbPie);
  });

  it('draws the slices one after the other and lists them', () => {
    show([50, 0, 30, 20]);
    expect(all('.bb-pie__slice').map((e) => e.getAttribute('stroke-dashoffset'))).toEqual([
      '0',
      '-50',
      '-80',
    ]);
    expect(texts('.bb-pie__label')).toEqual(['L0', 'L2', 'L3']);
    expect(texts('.bb-pie__percent')).toEqual(['50%', '30%', '20%']);
    expect(texts('.bb-pie__total')).toEqual(['sum']);
  });

  it('marks each row with its icon in the colour of its slice', () => {
    show([50, 50]);
    expect(all('.bb-pie__icon svg').map((e) => e.getAttribute('data-icon'))).toEqual([
      'file-video',
      'file',
    ]);
    expect((all('.bb-pie__icon')[0] as HTMLElement).style.color).toBe('red');
  });

  it('draws a full circle for a single one', () => {
    show([7]);
    expect(all('.bb-pie__slice')[0].getAttribute('stroke-dasharray')).toBe('100 0');
    expect(texts('.bb-pie__percent')).toEqual(['100%']);
  });

  it('does not round a small share to nothing, nor its neighbour to the whole', () => {
    show([9999, 1]);
    expect(texts('.bb-pie__percent')).toEqual(['>99%', '<1%']);
    expect(parseFloat(all('.bb-pie__slice')[1].getAttribute('stroke-dasharray')!)).toBeGreaterThan(
      0,
    );
  });

  it('shows only the empty ring without values', () => {
    show([0, 0]);
    expect(all('.bb-pie__slice')).toHaveLength(0);
    expect(all('.bb-pie__track')).toHaveLength(1);
  });

  it('marks the row of the slice under the mouse', () => {
    show([50, 50]);
    all('.bb-pie__slice')[1].dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(all('.bb-pie__row')[1].classList).toContain('bb-pie__row--on');
    expect(all('.bb-pie__slice')[0].classList).toContain('bb-pie__slice--dim');
  });
});
