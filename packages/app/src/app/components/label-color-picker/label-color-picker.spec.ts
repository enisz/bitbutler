import { TestBed } from '@angular/core/testing';
import { LABEL_COLORS } from '../../models/label-color.model';
import { LabelColorPicker } from './label-color-picker';

describe('LabelColorPicker', () => {
  it('offers every color, marks the current one and tells the picked one', () => {
    const fixture = TestBed.createComponent(LabelColorPicker);
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentRef.setInput('selected', 'teal');
    fixture.detectChanges();

    const swatches = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(swatches.map((s) => s.getAttribute('data-label-color'))).toEqual([...LABEL_COLORS]);
    expect(
      swatches
        .filter((s) => s.getAttribute('aria-checked') === 'true')
        .map((s) => s.getAttribute('data-label-color')),
    ).toEqual(['teal']);
    swatches[0].click();
    expect(picked).toHaveBeenCalledWith('red');
  });
});
