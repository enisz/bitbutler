import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FilterService } from '../../../../../services/filter.service';
import { TorrentNotesService } from '../../../../../services/torrent-notes.service';
import { NameCellRenderer, nameSelector } from './name-cell-renderer';

describe('nameSelector', () => {
  const select = (hash: string) =>
    nameSelector!({
      data: { hash },
      context: { getSearch: () => '', hasNote: (h: string) => h === 'a' },
    } as never);

  it('uses the component only for a torrent with a note', () => {
    expect(select('a')).toEqual({ component: NameCellRenderer });
    expect(select('b')).toBeUndefined();
  });
});

describe('NameCellRenderer', () => {
  let fixture: ComponentFixture<NameCellRenderer>;
  const setTooltip = vi.fn();
  const external = signal({ search: '' });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: FilterService, useValue: { external } },
        { provide: TorrentNotesService, useValue: { textOf: () => 'kept' } },
      ],
    });
    fixture = TestBed.createComponent(NameCellRenderer);
    fixture.componentInstance.agInit({ value: 'Ubuntu', data: { hash: 'a' }, setTooltip } as never);
    await fixture.whenStable();
  });

  it('shows the name, the icon and the search in the name', async () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent!.trim()).toBe('Ubuntu');
    expect(element.querySelector('.bb-note-icon')).not.toBeNull();
    external.set({ search: 'bun' });
    await fixture.whenStable();
    expect(element.querySelector('mark')!.textContent).toBe('bun');
  });

  it('has a tooltip for the name only while it is cut off', () => {
    const [value, isCutOff] = setTooltip.mock.lastCall!;
    expect(value).toBe('Ubuntu');
    expect(isCutOff()).toBe(false);
    const name = fixture.nativeElement.querySelector('.bb-name-cell__text');
    Object.defineProperty(name, 'scrollWidth', { value: 10 });
    expect(isCutOff()).toBe(true);
  });
});
