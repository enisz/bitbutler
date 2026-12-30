import { TestBed } from '@angular/core/testing';
import type { ICellRendererParams } from 'ag-grid-community';
import { LabelColor, LabelKind } from '../../../../../models/label-color.model';
import { Torrent } from '../../../../../models/torrent.model';
import { LabelColorsService } from '../../../../../services/label-colors.service';
import { LabelCellRenderer, labelSelector } from './label-cell-renderer';

type Params = ICellRendererParams<Torrent, string> & { kind: LabelKind };

describe('LabelCellRenderer', () => {
  const known: Record<string, LabelColor> = { 'tag 4K': 'amber', 'category Films, old': 'blue' };

  const create = (kind: LabelKind, value: string) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LabelColorsService,
          useValue: { of: (k: string, name: string) => known[`${k} ${name}`] ?? null },
        },
      ],
    });
    const fixture = TestBed.createComponent(LabelCellRenderer);
    fixture.componentInstance.agInit({ kind, value } as Params);
    fixture.detectChanges();
    const chips = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('.bb-label-chip')].map((chip) => [
        chip.textContent,
        chip.getAttribute('data-label-color'),
      ]);
    return { fixture, chips };
  };

  it('shows a badge for each tag, in its color', () => {
    const { fixture, chips } = create('tag', '4K, family');
    expect(chips()).toEqual([
      ['4K', 'amber'],
      ['family', null],
    ]);
    fixture.componentInstance.refresh({ value: 'other' } as Params);
    fixture.detectChanges();
    expect(chips()).toEqual([['other', null]]);
  });

  it('does not split a category at a comma', () => {
    expect(create('category', 'Films, old').chips()).toEqual([['Films, old', 'blue']]);
  });

  it('is not used for an empty cell', () => {
    const select = labelSelector('tag')!;
    expect(select({ value: '' } as Params)).toBeUndefined();
    expect(select({ value: 'a' } as Params)).toEqual({
      component: LabelCellRenderer,
      params: { kind: 'tag' },
    });
  });
});
