import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { FaIconComponent, IconDefinition } from '@fortawesome/angular-fontawesome';

export interface PieRow {
  key: string;
  label: string;
  value: number;
  /** The value as shown in the list. */
  text: string;
  /** A CSS colour. */
  color: string;
  /** Marks the row in the list, in the colour of the slice. */
  icon: IconDefinition;
}

/** Between two slices, in percent of the circle. */
const GAP = 0.5;
const SMALLEST = 0.3;

/** Shares of a whole: a ring with the total in the middle and a list of the amounts beside it. */
@Component({
  selector: 'app-bb-pie',
  imports: [FaIconComponent],
  templateUrl: './bb-pie.html',
  styleUrl: './bb-pie.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbPie {
  /** Drawn in this order; the ones without a value are left out. */
  public readonly rows = input.required<readonly PieRow[]>();
  public readonly total = input.required<string>();
  public readonly caption = input('');

  protected readonly hovered = signal<string | null>(null);

  protected readonly slices = computed(() => {
    const rows = this.rows().filter((row) => row.value > 0);
    const sum = rows.reduce((total, row) => total + row.value, 0);
    let start = 0;
    return rows.map((row) => {
      const share = (row.value / sum) * 100;
      const length = rows.length === 1 ? 100 : Math.max(share - GAP, SMALLEST);
      const slice = { ...row, dash: `${length} ${100 - length}`, offset: -start };
      start += share;
      return { ...slice, percent: percentText(share, rows.length === 1) };
    });
  });
}

function percentText(share: number, whole: boolean): string {
  if (whole) return '100%';
  if (share < 1) return '<1%';
  return share > 99 ? '>99%' : `${Math.round(share)}%`;
}
