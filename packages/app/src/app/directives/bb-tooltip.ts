import {
  Directive,
  ElementRef,
  HostListener,
  booleanAttribute,
  effect,
  inject,
  input,
} from '@angular/core';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';

export type BbTooltipVariant =
  'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark';

/**
 * The app's tooltip: `NgbTooltip` plus the app's styling options. The tooltip is rendered
 * outside the host element, so the classes added here are styled globally in `styles.scss`.
 *
 * - `singleLine` keeps the text on one line instead of wrapping at the default max width.
 * - `multiline` keeps the line breaks of the text and cuts it after some lines.
 * - `variant` colors the tooltip like the matching Bootstrap contextual color.
 * - `overflowOnly` shows the tooltip only while the host (or `overflowTarget`) is truncated.
 *
 * Tapping a button opens no tooltip: the button does something already, and the tooltip would stay on
 * top of that. Elsewhere, and on a text that is cut off, a tap is the only way to read it.
 */
@Directive({
  selector: '[bbTooltip]',
  exportAs: 'bbTooltip',
  hostDirectives: [
    {
      directive: NgbTooltip,
      inputs: [
        'ngbTooltip: bbTooltip',
        'placement',
        'container',
        'positionTarget',
        'triggers',
        'openDelay',
        'closeDelay',
        'disableTooltip',
      ],
    },
  ],
})
export class BbTooltip {
  public readonly singleLine = input(false, { transform: booleanAttribute });
  public readonly multiline = input(false, { transform: booleanAttribute });
  public readonly variant = input<BbTooltipVariant | undefined>(undefined);
  public readonly overflowOnly = input(false, { transform: booleanAttribute });
  public readonly overflowTarget = input<HTMLElement | undefined>(undefined);

  private readonly tooltip = inject(NgbTooltip, { self: true });
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Until a mouse comes or a key is pressed: closing a dialog gives the focus back to the button. */
  private touched = false;

  constructor() {
    // `NgbTooltip` takes the function for its triggers when it is initialized, which is after this.
    const open = this.tooltip.open.bind(this.tooltip);
    this.tooltip.open = (context) => {
      if (!this.isTapped()) open(context);
    };
    effect(() => {
      this.tooltip.tooltipClass = [
        this.singleLine() ? 'bb-tooltip-single-line' : '',
        this.multiline() ? 'bb-tooltip-multiline' : '',
        this.variant(),
      ]
        .filter(Boolean)
        .join(' ');
    });
  }

  public open(): void {
    this.tooltip.open();
  }

  public close(): void {
    this.tooltip.close();
  }

  public isOpen(): boolean {
    return this.tooltip.isOpen();
  }

  @HostListener('pointerenter', ['$event'])
  @HostListener('pointerdown', ['$event'])
  protected onPointer(event: PointerEvent): void {
    this.touched = event.pointerType === 'touch';
  }

  @HostListener('keydown')
  protected onKeydown(): void {
    this.touched = false;
  }

  @HostListener('mouseenter')
  protected onMouseEnter(): void {
    if (!this.overflowOnly()) return;

    const element = this.overflowTarget() ?? this.elementRef.nativeElement;
    this.tooltip.disableTooltip = element.scrollWidth <= element.offsetWidth;
  }

  private isTapped(): boolean {
    return (
      this.touched &&
      !this.overflowOnly() &&
      this.elementRef.nativeElement instanceof HTMLButtonElement
    );
  }
}
