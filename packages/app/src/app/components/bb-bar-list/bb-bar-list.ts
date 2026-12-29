import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BbTooltip } from '../../directives/bb-tooltip';

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** The value as shown at the end of the row. */
  text: string;
  /** After the value, left out in a narrow place. */
  note?: string;
  tooltip?: string;
  /** Whether the row can be picked. */
  clickable?: boolean;
}

/** Amounts side by side: one horizontal bar per row, the longest fills the width. */
@Component({
  selector: 'app-bb-bar-list',
  imports: [BbTooltip],
  templateUrl: './bb-bar-list.html',
  styleUrl: './bb-bar-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbBarList {
  public readonly rows = input.required<readonly BarRow[]>();
  public readonly picked = output<string>();

  private readonly max = computed(() => Math.max(0, ...this.rows().map((row) => row.value)));

  protected readonly hasNotes = computed(() => this.rows().some((row) => row.note));

  protected width(row: BarRow): number {
    return this.max() > 0 ? (row.value / this.max()) * 100 : 0;
  }
}
