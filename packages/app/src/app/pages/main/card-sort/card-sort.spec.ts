import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { CardSort } from './card-sort';

describe('CardSort', () => {
  let fixture: ComponentFixture<CardSort>;
  const setSort = vi.fn();

  beforeEach(() => {
    setSort.mockReset();
    TestBed.configureTestingModule({
      imports: [CardSort, TranslateModule.forRoot()],
      providers: [
        {
          provide: TorrentListStateService,
          useValue: { sort: signal({ key: 'name', desc: false }), setSort },
        },
      ],
    });
    fixture = TestBed.createComponent(CardSort);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    document.body.querySelectorAll('.dropdown-menu').forEach((menu) => menu.remove());
  });

  it('shows the current sort on the toggle', () => {
    expect(fixture.nativeElement.querySelector('button').textContent).toContain(
      'pages.main.cards.sort.name',
    );
  });

  it('offers every card sort key and sets the chosen one', () => {
    const items = Array.from(document.querySelectorAll<HTMLButtonElement>('.dropdown-item'));
    expect(items).toHaveLength(8);
    items[2].click();
    expect(setSort).toHaveBeenCalledWith('size');
  });
});
