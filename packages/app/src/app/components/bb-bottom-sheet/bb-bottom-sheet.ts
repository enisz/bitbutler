import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { BackService } from '../../services/back.service';

@Component({
  selector: 'app-bb-bottom-sheet',
  standalone: true,
  templateUrl: './bb-bottom-sheet.html',
  styleUrl: './bb-bottom-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'close()',
  },
})
export class BbBottomSheet {
  public readonly open = model(false);
  public readonly title = input<string>('');

  constructor() {
    inject(BackService).closeWhile(this.open, () => this.close());
  }

  protected close(): void {
    if (this.open()) this.open.set(false);
  }
}
