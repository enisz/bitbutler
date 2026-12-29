import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { FilterService } from '../../../services/filter.service';
import { SpecialFilterBar } from './special-filter-bar';

describe('SpecialFilterBar', () => {
  let fixture: ComponentFixture<SpecialFilterBar>;
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  it('names the filter and takes it off', () => {
    TestBed.configureTestingModule({ imports: [SpecialFilterBar, TranslateModule.forRoot()] });
    fixture = TestBed.createComponent(SpecialFilterBar);
    const filters = TestBed.inject(FilterService);
    fixture.detectChanges();
    expect(q('special-filter')).toBeNull();

    filters.setSpecial('idle');
    fixture.detectChanges();
    expect(q('special-filter').textContent).toContain('pages.main.special-filter.idle');

    q('special-filter-clear').click();
    fixture.detectChanges();
    expect(filters.external().special).toBeNull();
    expect(q('special-filter')).toBeNull();
  });
});
