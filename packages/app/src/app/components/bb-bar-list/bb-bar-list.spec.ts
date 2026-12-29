import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BbBarList } from './bb-bar-list';

describe('BbBarList', () => {
  let fixture: ComponentFixture<BbBarList>;

  const bars = () =>
    [...fixture.nativeElement.querySelectorAll('.bb-bar__fill')].map(
      (bar: HTMLElement) => bar.style.width,
    );

  beforeEach(() => {
    fixture = TestBed.createComponent(BbBarList);
  });

  it('draws the bars relative to the largest', () => {
    fixture.componentRef.setInput('rows', [
      { key: 'a', label: 'A', value: 200, text: '200' },
      { key: 'b', label: 'B', value: 50, text: '50' },
    ]);
    fixture.detectChanges();
    expect(bars()).toEqual(['100%', '25%']);
  });

  it('copes with only zeros', () => {
    fixture.componentRef.setInput('rows', [{ key: 'a', label: 'A', value: 0, text: '0' }]);
    fixture.detectChanges();
    expect(bars()).toEqual(['0%']);
  });

  it('reports only the rows that can be picked', () => {
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentRef.setInput('rows', [
      { key: 'a', label: 'A', value: 1, text: '1', clickable: true },
      { key: 'b', label: 'B', value: 1, text: '1' },
    ]);
    fixture.detectChanges();
    for (const row of fixture.nativeElement.querySelectorAll('.bb-bar')) row.click();
    expect(picked.mock.calls).toEqual([['a']]);
  });
});
