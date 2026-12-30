import { Clipboard } from '@angular/cdk/clipboard';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnDestroy,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { fromEvent } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { LabelColorPicker } from '../../../../components/label-color-picker/label-color-picker';
import { BbTooltip } from '../../../../directives/bb-tooltip';
import { AppCommand } from '../../../../models/command.model';
import { CommandBusService } from '../../../../services/command-bus.service';
import { CANCEL_ANCESTOR_CLOSE, CLOSE_ROOT, CONTEXT_MENU_CONFIG } from './context-menu.tokens';
import type { ContextMenuConfig, ContextMenuEntry } from './context-menu.types';

@Component({
  selector: 'app-context-menu',
  standalone: true,
  imports: [CommonModule, FontAwesomeModule, BbTooltip, LabelColorPicker, TranslatePipe],
  templateUrl: './context-menu.html',
  styleUrl: './context-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContextMenu implements OnDestroy {
  private readonly overlayRef = inject(OverlayRef);
  private readonly overlay = inject(Overlay);
  private readonly injector = inject(Injector);
  readonly config = inject<ContextMenuConfig>(CONTEXT_MENU_CONFIG);
  private readonly clipboard = inject(Clipboard);
  private readonly commandBus = inject(CommandBusService);

  private readonly cancelAncestorClose = inject(CANCEL_ANCESTOR_CLOSE, { optional: true });

  private readonly closeRoot = inject(CLOSE_ROOT, { optional: true });

  readonly faChevronRight = faChevronRight;
  readonly activeSubmenuId = signal<string | null>(null);

  private childOverlayRef?: OverlayRef;
  private openTimer?: ReturnType<typeof setTimeout>;
  private closeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.overlayRef
      .detachments()
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.disposeChild());
  }

  get items(): ContextMenuEntry[] {
    const items = this.config.items;
    let end = items.length;
    // Entries are built from conditionally-included groups (e.g. a group followed by a
    // divider), so the group after it can end up omitted at render time, leaving a
    // trailing divider with nothing below it.
    while (end > 0 && items[end - 1].kind === 'divider') end--;
    return end === items.length ? items : items.slice(0, end);
  }

  close(): void {
    this.overlayRef.dispose();
  }

  onEntryClick(entry: ContextMenuEntry): void {
    if (entry.kind !== 'item' || entry.disabled) {
      return;
    }

    if (typeof entry.action === 'function') {
      entry.action();
    } else if (entry.action) {
      this.commandBus.emit(entry.action);
    }

    this.closeAll();
  }

  /** This menu and the ones it was opened from. */
  protected closeAll(): void {
    (this.closeRoot ?? (() => this.close()))();
  }

  onSubmenuEnter(
    entry: Extract<ContextMenuEntry, { kind: 'submenu' }>,
    triggerEl: HTMLElement,
  ): void {
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    if (entry.disabled) return;
    this.openTimer = setTimeout(() => {
      this.disposeChild();

      const positionStrategy = this.overlay
        .position()
        .flexibleConnectedTo(triggerEl)
        .withPositions([
          { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top' },
          { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top' },
        ])
        .withPush(true)
        .withViewportMargin(8)
        .withFlexibleDimensions(false);

      this.childOverlayRef = this.overlay.create({
        positionStrategy,
        scrollStrategy: this.overlay.scrollStrategies.reposition(),
        panelClass: 'bb-context-menu-panel',
      });

      fromEvent(this.childOverlayRef.overlayElement, 'mouseenter')
        .pipe(takeUntil(this.childOverlayRef.detachments()))
        .subscribe(() => {
          clearTimeout(this.closeTimer);

          this.cancelAncestorClose?.();
        });
      fromEvent(this.childOverlayRef.overlayElement, 'mouseleave')
        .pipe(takeUntil(this.childOverlayRef.detachments()))
        .subscribe(() => {
          this.closeTimer = setTimeout(() => this.disposeChild(), 150);
        });

      const cancelThisAndAncestors = () => {
        clearTimeout(this.closeTimer);
        this.cancelAncestorClose?.();
      };

      const inj = Injector.create({
        parent: this.injector,
        providers: [
          { provide: CONTEXT_MENU_CONFIG, useValue: { items: entry.children } },
          { provide: OverlayRef, useValue: this.childOverlayRef },
          { provide: CANCEL_ANCESTOR_CLOSE, useValue: cancelThisAndAncestors },
          { provide: CLOSE_ROOT, useValue: this.closeRoot ?? (() => this.close()) },
        ],
      });

      this.childOverlayRef.attach(new ComponentPortal(ContextMenu, null, inj));
      this.activeSubmenuId.set(entry.id);
    }, 150);
  }

  onSubmenuLeave(): void {
    clearTimeout(this.openTimer);
    this.closeTimer = setTimeout(() => this.disposeChild(), 150);
  }

  private disposeChild(): void {
    clearTimeout(this.openTimer);
    clearTimeout(this.closeTimer);
    this.childOverlayRef?.dispose();
    this.childOverlayRef = undefined;
    this.activeSubmenuId.set(null);
  }

  trackBy(i: number, e: ContextMenuEntry): string {
    if (e.kind === 'item') return `item:${e.id}`;
    if (e.kind === 'submenu') return `submenu:${e.id}`;
    if (e.kind === 'header') return `header:${e.label}`;
    return `${e.kind}:${i}`;
  }

  ngOnDestroy(): void {
    this.disposeChild();
  }

  copy(value: string): void {
    this.clipboard.copy(value);
  }

  emit(cmd: AppCommand): void {
    this.commandBus.emit(cmd);
  }

  protected readonly asHtmlElement = (el: EventTarget | null): HTMLElement => el as HTMLElement;
}
