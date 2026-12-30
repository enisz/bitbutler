import { ChangeDetectionStrategy, Component, inject, input, model } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { TranslatePipe } from '@ngx-translate/core';
import { ContextMenuEntry } from '../../pages/main/grid/context-menu/context-menu.types';
import { CommandBusService } from '../../services/command-bus.service';
import { BbBottomSheet } from '../bb-bottom-sheet/bb-bottom-sheet';
import { LabelColorPicker } from '../label-color-picker/label-color-picker';

type MenuItem = Extract<ContextMenuEntry, { kind: 'item' }>;

/** A context menu as a bottom sheet, for touch: headers, dividers, colors and items; a tap runs and closes. */
@Component({
  selector: 'app-bb-menu-sheet',
  imports: [BbBottomSheet, FontAwesomeModule, LabelColorPicker, TranslatePipe],
  templateUrl: './bb-menu-sheet.html',
  styleUrl: './bb-menu-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbMenuSheet {
  public readonly open = model(false);
  public readonly title = input('');
  public readonly subtitle = input('');
  /** Flat entries: the caller flattens submenus. */
  public readonly entries = input<ContextMenuEntry[]>([]);

  private readonly commandBus = inject(CommandBusService);

  protected run(entry: MenuItem): void {
    this.open.set(false);
    if (typeof entry.action === 'function') entry.action();
    else if (entry.action) this.commandBus.emit(entry.action);
  }
}
