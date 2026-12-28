import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  model,
} from '@angular/core';
import { BackService } from '../../services/back.service';
import { isBehindDialog } from '../../utils/top-dialog';

@Component({
  selector: 'app-bb-bottom-sheet',
  standalone: true,
  templateUrl: './bb-bottom-sheet.html',
  styleUrl: './bb-bottom-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class BbBottomSheet {
  public readonly open = model(false);
  public readonly title = input<string>('');

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    inject(BackService).closeWhile(this.open, () => this.close());
  }

  protected onEscape(): void {
    if (!isBehindDialog(this.element)) this.close();
  }

  protected close(): void {
    if (this.open()) this.open.set(false);
  }
}
