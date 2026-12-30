import { Injectable, inject } from '@angular/core';
import { faDropletSlash } from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import { LabelColor, LabelKind } from '../models/label-color.model';
import type { ContextMenuEntry } from '../pages/main/grid/context-menu/context-menu.types';
import { LabelColorsService } from './label-colors.service';
import { ToastService } from './toast.service';

/** The part of a menu where the color of tags or categories is chosen. */
@Injectable({ providedIn: 'root' })
export class LabelColorMenuService {
  private readonly labelColors = inject(LabelColorsService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  public entries(kind: LabelKind, names: readonly string[]): ContextMenuEntry[] {
    const colors = new Set(names.map((name) => this.labelColors.of(kind, name)));
    const [first] = colors;
    const entries: ContextMenuEntry[] = [
      {
        kind: 'colors',
        selected: colors.size === 1 ? first : null,
        pick: (color) => void this.set(kind, names, color),
      },
    ];
    if (colors.size > 1 || first) {
      entries.push({
        kind: 'item',
        id: 'remove-color',
        label: 'components.label-color.remove',
        icon: faDropletSlash,
        action: () => void this.set(kind, names, null),
      });
    }
    return entries;
  }

  private async set(
    kind: LabelKind,
    names: readonly string[],
    color: LabelColor | null,
  ): Promise<void> {
    try {
      await this.labelColors.set(kind, names, color);
    } catch (error) {
      this.toastService.danger(
        error instanceof Error ? error.message : String(error),
        this.translateService.instant('components.label-color.save-failed-title'),
      );
    }
  }
}
