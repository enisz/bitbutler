import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { SelectionHeader } from './selection-header';

describe('SelectionHeader', () => {
  let fixture: ComponentFixture<SelectionHeader>;
  const selectAll = vi.fn();
  const clearSelection = vi.fn();

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    selectAll.mockReset();
    clearSelection.mockReset();
    TestBed.configureTestingModule({
      imports: [SelectionHeader, TranslateModule.forRoot()],
      providers: [
        { provide: SelectionStoreService, useValue: { selected: signal([{}, {}]) } },
        { provide: TorrentListStateService, useValue: { selectAll, clearSelection } },
      ],
    });
    fixture = TestBed.createComponent(SelectionHeader);
    fixture.detectChanges();
  });

  it('shows how many are selected', () => {
    expect(fixture.componentInstance.count()).toBe(2);
    expect(q('selection-count')).not.toBeNull();
  });

  it('selects all and closes', () => {
    q('selection-select-all').click();
    q('selection-close').click();
    expect(selectAll).toHaveBeenCalled();
    expect(clearSelection).toHaveBeenCalled();
  });
});
