import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { PieceMap, PieceMapSource } from './piece-map';

describe('PieceMap', () => {
  it('shows the map of the source and follows it', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: NgbActiveModal, useValue: { dismiss: vi.fn() } }],
    });
    const states = signal<readonly number[]>([2, 0]);
    const source: PieceMapSource = { states, files: signal([]), variant: signal('success') };
    const fixture = TestBed.createComponent(PieceMap);
    fixture.componentRef.setInput('name', 'a.iso');
    fixture.componentRef.setInput('source', source);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const have = () => element.querySelector('[data-testid="legend-have"] b')?.textContent;

    expect(element.textContent).toContain('a.iso');
    expect(have()).toBe('1');
    states.set([2, 2]);
    fixture.detectChanges();
    expect(have()).toBe('2');
  });
});
