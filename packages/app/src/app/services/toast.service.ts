import { GlobalPositionStrategy, Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Injectable, SecurityContext, effect, inject, untracked } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { ToastOverlay } from '../components/toast-overlay/toast-overlay';
import { NotificationCategory, categoryForToastType } from '../models/notification.model';
import { Toast, ToastAction, ToastType } from '../models/toast.model';
import { NotificationPolicyService } from './notification-policy.service';
import { NotificationService } from './notification.service';
import { FormFactor, PlatformService } from './platform.service';
import { ThemeService } from './theme.service';

// A toast with actions has to outlive a glance: errors stay until dismissed, anything else gets
// a longer window than a plain toast. Hover/focus still pauses the timer.
const ACTION_TOAST_DURATION_MS = 8000;
const MAX_TOAST_ACTIONS = 2;

/**
 * Where the toast stack sits, by form factor: bottom right on a desktop, bottom center at the
 * bottom sheet's width on a tablet, the full width on a phone. Its height is set by the bars at
 * the bottom of the window (see registerAnchor).
 */
export const TOAST_PLACEMENT: Record<FormFactor, { width: string; side: 'right' | 'center' }> = {
  desktop: { width: '380px', side: 'right' },
  tablet: { width: 'min(640px, calc(100vw - 32px))', side: 'center' },
  phone: { width: 'calc(100vw - 16px)', side: 'center' },
};
/** A bar the toasts sit above, or a function that finds it when they are placed. */
export type ToastAnchorTarget = Element | (() => Element | null);

/** Above the bottom edge, or the buttons of Android, when no bar is there. */
export const TOAST_EDGE_BOTTOM = 'calc(16px + env(safe-area-inset-bottom, 0px))';
/** The gap between the stack and the bar it sits on. */
const ANCHOR_GAP_PX = 8;
const DESKTOP_RIGHT_OFFSET = '16px';
const COPIED_MAX_LENGTH = 200;

// A countdown runs only while its toast is shown and not hovered: a toast that waits its turn
// on a phone keeps the time it had left.
type TimerState = {
  timeoutId: number | null;
  startedAt: number;
  remainingMs: number;
  hovered: boolean;
  hidden: boolean;
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly overlay = inject(Overlay);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly themeService = inject(ThemeService);
  private readonly translateService = inject(TranslateService);
  private readonly notificationPolicy = inject(NotificationPolicyService);
  private readonly notificationService = inject(NotificationService);
  private readonly platform = inject(PlatformService);

  private overlayRef?: OverlayRef;
  private container?: ToastOverlay;

  private timers = new Map<string, TimerState>();

  /** The bars at the bottom of the window that the stack sits above (see registerAnchor). */
  private readonly anchors = new Set<ToastAnchorTarget>();

  constructor() {
    // Rotating or resizing across a form factor boundary, or opening or leaving the torrent list,
    // moves and resizes the open stack.
    effect(() => {
      const factor = this.platform.formFactor();
      if (!this.overlayRef) return;
      this.overlayRef.updatePositionStrategy(this.getPositionStrategy(factor));
      this.overlayRef.updateSize({ width: TOAST_PLACEMENT[factor].width });
      // The phone shows fewer toasts: hold the ones that drop out of view, run the ones that return.
      untracked(() => this.syncTimers());
    });
  }

  private ensureContainer() {
    if (this.container) return;

    const factor = this.platform.formFactor();
    this.overlayRef = this.overlay.create({
      positionStrategy: this.getPositionStrategy(factor),
      width: TOAST_PLACEMENT[factor].width,
      panelClass: 'bb-toast-overlay-pane',
      scrollStrategy: this.overlay.scrollStrategies.noop(),
      hasBackdrop: false,
    });

    const ref = this.overlayRef.attach(new ComponentPortal(ToastOverlay));
    this.container = ref.instance;
  }

  /**
   * A bar at the bottom of the window, such as the torrent list's status bar or a full screen
   * dialog's footer: the stack sits just above the highest one that is on screen and not covered.
   * A function is called each time the stack is placed, for a bar that comes and goes.
   * Returns the function that takes it away again.
   */
  registerAnchor(el: ToastAnchorTarget): () => void {
    this.anchors.add(el);
    this.refreshPosition();
    return () => {
      this.anchors.delete(el);
      this.refreshPosition();
    };
  }

  /** Places the open stack again, after a bar moved or changed size. */
  refreshPosition(): void {
    this.overlayRef?.updatePositionStrategy(
      this.getPositionStrategy(untracked(this.platform.formFactor)),
    );
  }

  private bottomOffset(): string {
    let offset = 0;
    for (const anchor of this.anchors) {
      const el = typeof anchor === 'function' ? anchor() : anchor;
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // A bar under a dialog or its backdrop does not count.
      const hit = document.elementFromPoint?.(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      if (hit && !el.contains(hit)) continue;
      offset = Math.max(offset, window.innerHeight - rect.top);
    }
    return offset > 0 ? `${Math.round(offset + ANCHOR_GAP_PX)}px` : TOAST_EDGE_BOTTOM;
  }

  private getPositionStrategy(factor: FormFactor): GlobalPositionStrategy {
    const placement = TOAST_PLACEMENT[factor];
    const strategy = this.overlay.position().global().bottom(this.bottomOffset());
    return placement.side === 'right'
      ? strategy.right(DESKTOP_RIGHT_OFFSET)
      : strategy.centerHorizontally();
  }

  private sanitizeHtml(html: string): string {
    return this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
  }

  showHtml(
    html: string,
    opts: {
      title?: string;
      type?: ToastType;
      duration?: number;
      actions?: ToastAction[];
      onDismiss?: () => void;
      category?: NotificationCategory;
      notifyOs?: boolean;
    } = {},
  ): string {
    const type = opts.type ?? 'info';
    const title = opts.title ?? this.translateService.instant('general.toast.notification');
    const category = opts.category ?? categoryForToastType(type);
    const safeHtml = this.sanitizeHtml(html);
    const actions = opts.actions?.slice(0, MAX_TOAST_ACTIONS);

    const plainText = this.htmlToText(safeHtml);
    if (opts.notifyOs !== false && this.notificationPolicy.allowOs(category, title, plainText)) {
      void this.notificationService.send(title, plainText);
    }

    if (!this.notificationPolicy.allowApp(category)) {
      return '';
    }

    // The same toast again (a second copy, say) restarts the one on screen instead of stacking.
    const repeat = actions?.length
      ? undefined
      : this.container
          ?.toasts()
          .find(
            (t) =>
              !t.isClosing &&
              !t.actions?.length &&
              t.title === title &&
              t.html === safeHtml &&
              t.type === type,
          );
    if (repeat) {
      this.container!.repeat(repeat.id);
      if (repeat.duration > 0) this.startTimer(repeat.id, repeat.duration);
      this.syncTimers();
      return repeat.id;
    }

    this.ensureContainer();
    // The bars may have changed since the stack was placed (a dialog opened over the list).
    this.refreshPosition();

    const toast: Toast = {
      id: crypto.randomUUID(),
      title,
      html: safeHtml,
      type,
      duration: opts.duration ?? this.defaultDuration(type, actions),
      actions,
      onDismiss: opts.onDismiss,
    };

    this.container!.add(toast);

    if (toast.duration > 0) {
      this.startTimer(toast.id, toast.duration);
    }
    this.syncTimers();
    return toast.id;
  }

  showText(
    message: string,
    opts: {
      title?: string;
      type?: ToastType;
      duration?: number;
      actions?: ToastAction[];
      onDismiss?: () => void;
      category?: NotificationCategory;
      notifyOs?: boolean;
    } = {},
  ): string {
    const html = message
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('\n', '<br>');
    return this.showHtml(html, opts);
  }

  /**
   * The toast after a copy to the clipboard: the value itself, or, for a value of several lines,
   * the name of what was copied. None where the system says it itself, over the same spot.
   */
  copied(value: string, field: string): void {
    if (window.bitbutler.systemConfirmsCopy) return;
    const message = value.includes('\n')
      ? field
      : value.length > COPIED_MAX_LENGTH
        ? value.slice(0, COPIED_MAX_LENGTH) + '…'
        : value;
    this.showText(message, {
      title: this.translateService.instant('general.toast.copied-to-clipboard'),
      type: 'info',
    });
  }

  private defaultDuration(type: ToastType, actions?: ToastAction[]): number {
    if (!actions?.length) return 6000;
    return type === 'danger' ? 0 : ACTION_TOAST_DURATION_MS;
  }

  private htmlToText(html: string): string {
    const withBreaks = html.replace(/<br\s*\/?>/gi, '\n');
    return new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? '';
  }

  dismiss(id: string, opts: { actionChosen?: boolean } = {}) {
    if (!opts.actionChosen) {
      this.container
        ?.toasts()
        .find((t) => t.id === id && !t.isClosing)
        ?.onDismiss?.();
    }
    this.clearTimer(id);
    this.container?.beginDismiss(id);

    setTimeout(() => {
      this.container?.remove(id);
      this.syncTimers();
      this.cleanupOverlayIfEmpty();
    }, 350);
  }

  pause(id: string) {
    const s = this.timers.get(id);
    if (!s || s.hovered) return;
    s.hovered = true;
    this.halt(s);
  }

  resume(id: string) {
    const s = this.timers.get(id);
    if (!s || !s.hovered) return;
    s.hovered = false;
    this.run(id, s);
  }

  private startTimer(id: string, ms: number) {
    this.clearTimer(id);
    const state: TimerState = {
      timeoutId: null,
      startedAt: 0,
      remainingMs: ms,
      hovered: false,
      hidden: !this.isShown(id),
    };
    this.timers.set(id, state);
    this.run(id, state);
  }

  /** Holds the countdown of every toast that waits and lets the shown ones run. */
  private syncTimers() {
    for (const [id, s] of this.timers) {
      s.hidden = !this.isShown(id);
      if (s.hidden) {
        // Its element is gone, and with it the pointer: no mouseleave will ever clear the hover.
        s.hovered = false;
        this.halt(s);
      } else {
        this.run(id, s);
      }
    }
  }

  private isShown(id: string): boolean {
    return this.container?.visibleToasts().some((t) => t.id === id) ?? false;
  }

  private run(id: string, s: TimerState) {
    if (s.hovered || s.hidden || s.timeoutId !== null) return;
    if (s.remainingMs <= 0) {
      this.dismiss(id);
      return;
    }
    s.startedAt = performance.now();
    s.timeoutId = window.setTimeout(() => this.dismiss(id), s.remainingMs);
  }

  private halt(s: TimerState) {
    if (s.timeoutId === null) return;
    s.remainingMs = Math.max(0, s.remainingMs - (performance.now() - s.startedAt));
    clearTimeout(s.timeoutId);
    s.timeoutId = null;
  }

  private clearTimer(id: string) {
    const s = this.timers.get(id);
    if (s && s.timeoutId !== null) {
      clearTimeout(s.timeoutId);
    }
    this.timers.delete(id);
  }

  private cleanupOverlayIfEmpty() {
    if (!this.container) return;
    if (this.container.toasts().length !== 0) return;

    this.overlayRef?.dispose();
    this.overlayRef = undefined;
    this.container = undefined;
  }

  primary(html: string, title: string, duration = 6000): string {
    return this.showHtml(html, { type: 'primary', title, duration });
  }

  secondary(html: string, title: string, duration = 6000): string {
    return this.showHtml(html, { type: 'secondary', title, duration });
  }

  success(html: string, title?: string, duration = 6000): string {
    return this.showHtml(html, {
      type: 'success',
      title: title ?? this.translateService.instant('general.toast.success'),
      duration,
    });
  }

  danger(html: string, title?: string, duration?: number, actions?: ToastAction[]): string {
    return this.showHtml(html, {
      type: 'danger',
      title: title ?? this.translateService.instant('general.toast.error'),
      duration: duration ?? (actions?.length ? undefined : 6000),
      actions,
    });
  }

  warning(html: string, title?: string, duration = 6000): string {
    return this.showHtml(html, {
      type: 'warning',
      title: title ?? this.translateService.instant('general.toast.warning'),
      duration,
    });
  }

  info(html: string, title?: string, duration = 6000): string {
    return this.showHtml(html, {
      type: 'info',
      title: title ?? this.translateService.instant('general.toast.info'),
      duration,
    });
  }

  light(html: string, title: string, duration = 6000): string {
    return this.showHtml(html, { type: 'light', title, duration });
  }

  dark(html: string, title: string, duration = 6000): string {
    return this.showHtml(html, { type: 'dark', title, duration });
  }

  // The inverse of the current mode, so the toast stands out from the surface behind it.
  adaptiveType(): 'light' | 'dark' {
    let mode = this.themeService.mode();

    if (mode === 'system') {
      mode = this.themeService.getSystemMode();
    }

    return mode === 'light' ? 'dark' : 'light';
  }

  adaptive(html: string, title: string, duration = 6000): string {
    return this.adaptiveType() === 'dark'
      ? this.dark(html, title, duration)
      : this.light(html, title, duration);
  }
}
