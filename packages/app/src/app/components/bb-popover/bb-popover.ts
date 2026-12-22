import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faCircleQuestion } from '@fortawesome/free-solid-svg-icons';
import { NgbPopover, NgbPopoverConfig, Placement } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'bb-popover',
  imports: [FontAwesomeModule, NgbPopover],
  templateUrl: './bb-popover.html',
  styleUrl: './bb-popover.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbPopover {
  private readonly ngbPopoverConfig = inject(NgbPopoverConfig);

  readonly subject = input('');
  readonly description = input<string | TemplateRef<Element>>('');
  readonly placement = input<Placement>('right');
  /** The preferred side first, then top, bottom and the sides, so it never ends up off screen. */
  readonly placements = computed<Placement[]>(() => [
    ...new Set<Placement>([this.placement() as Placement, 'top', 'bottom', 'right', 'left']),
  ]);
  faCircleQuestion = faCircleQuestion;

  constructor() {
    this.ngbPopoverConfig.container = 'body';
  }
}
