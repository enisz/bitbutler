import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbTooltip } from '../../directives/bb-tooltip';
import { DropdownBack } from '../../directives/dropdown-back';
import { PlatformService } from '../../services/platform.service';
import { fitToViewport } from '../../utils/dropdown-popper';
import { BbBottomSheet } from '../bb-bottom-sheet/bb-bottom-sheet';
import { BbAction, BbActionGroup } from './bb-action-bar.model';

/** What fits on a phone before the rest goes behind More. */
const PHONE_LIMIT = 4;

function moreAction(hidden: BbAction[]): BbAction {
  const plain = hidden.filter((action) => !action.groups);
  const groups: BbActionGroup[] = plain.length ? [{ id: 'more', actions: plain }] : [];
  // A hidden action with its own submenu keeps its groups, as sections under its label.
  for (const action of hidden.filter((a) => a.groups)) {
    action.groups!.forEach((group, index) =>
      groups.push({
        ...group,
        id: `${action.id}.${group.id}`,
        labelKey: group.labelKey ?? (index === 0 ? action.labelKey : undefined),
      }),
    );
  }
  return { id: 'more', labelKey: 'general.button.more', icon: faEllipsis, groups };
}

/**
 * A row of icon-over-label buttons. On a phone, or with `spread`, they share the full width. Actions that do not fit go behind More. Submenus open as a
 * bottom sheet on a phone and as a dropup elsewhere. `[barEnd]` content sits at the right end.
 */
@Component({
  selector: 'app-bb-action-bar',
  imports: [
    NgTemplateOutlet,
    FontAwesomeModule,
    NgbDropdownModule,
    DropdownBack,
    TranslatePipe,
    BbBottomSheet,
    BbTooltip,
  ],
  templateUrl: './bb-action-bar.html',
  styleUrl: './bb-action-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbActionBar {
  public readonly actions = input.required<BbAction[]>();
  public readonly maxVisible = input<number | null>(null);
  /** Equal shares of the full width everywhere, as on a phone. */
  public readonly spread = input(false);
  /** Centers the actions where they do not share the full width (not on a phone, not spread). */
  public readonly centered = input(false);

  private readonly platform = inject(PlatformService);

  protected readonly isPhone = this.platform.isPhone;
  protected readonly fitToViewport = fitToViewport;
  protected readonly sheetActionId = signal<string | null>(null);

  protected readonly visible = computed<BbAction[]>(() => {
    const actions = this.actions();
    const limit = this.maxVisible() ?? (this.isPhone() ? PHONE_LIMIT : Infinity);
    if (actions.length <= limit) return actions;
    return [...actions.slice(0, limit - 1), moreAction(actions.slice(limit - 1))];
  });

  // Looked up by id, so the open sheet follows changes of the actions.
  protected readonly sheetAction = computed(() =>
    this.visible().find((action) => action.id === this.sheetActionId()),
  );

  protected onClick(action: BbAction): void {
    if (action.groups) {
      if (this.isPhone()) this.sheetActionId.set(action.id);
    } else {
      action.run?.();
    }
  }

  protected onMenuClick(action: BbAction): void {
    this.sheetActionId.set(null);
    action.run?.();
  }

  protected onSheetOpenChange(open: boolean): void {
    if (!open) this.sheetActionId.set(null);
  }
}
