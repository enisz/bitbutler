import { TestBed } from '@angular/core/testing';
import { BbPieceBar } from './bb-piece-bar';

describe('BbPieceBar', () => {
  it('draws the pieces that are there and the ones being downloaded', () => {
    const fixture = TestBed.createComponent(BbPieceBar);
    fixture.componentRef.setInput('pieces', [2, 2, 1, 0]);
    fixture.detectChanges();

    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 4 1');
    expect([...svg.querySelectorAll('path')].map((path) => path.getAttribute('d'))).toEqual([
      'M0 0H2V1H0z',
      'M2 0H3V1H2z',
    ]);
  });
});
