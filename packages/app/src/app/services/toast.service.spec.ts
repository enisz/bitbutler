import { Overlay } from '@angular/cdk/overlay';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { ToastOverlay } from '../components/toast-overlay/toast-overlay';
import { NotificationPolicyService } from './notification-policy.service';
import { NotificationService } from './notification.service';
import { FormFactor, PlatformService } from './platform.service';
import { ThemeService } from './theme.service';
import { TOAST_EDGE_BOTTOM, TOAST_PLACEMENT, ToastService } from './toast.service';

describe('ToastService - showText()', () => {
  let service: ToastService;
  let mockOverlay: any;
  let mockContainer: any;
  let mockThemeService: any;
  let mockSanitizer: any;
  let mockTranslate: { instant: ReturnType<typeof vi.fn> };
  let mockPolicy: { allowApp: ReturnType<typeof vi.fn>; allowOs: ReturnType<typeof vi.fn> };
  let mockNotificationService: { send: ReturnType<typeof vi.fn> };
  let formFactor: ReturnType<typeof signal<FormFactor>>;

  beforeEach(() => {
    formFactor = signal<FormFactor>('desktop');
    mockContainer = {
      add: vi.fn(),
      toasts: () => [],
      visibleToasts: () => mockContainer.toasts(),
      beginDismiss: vi.fn(),
      remove: vi.fn(),
    };

    mockOverlay = {
      create: vi.fn().mockReturnValue({
        attach: vi.fn().mockReturnValue({ instance: mockContainer }),
        dispose: vi.fn(),
        updatePositionStrategy: vi.fn(),
        updateSize: vi.fn(),
      }),
      position: vi.fn().mockReturnValue({
        global: vi.fn().mockReturnValue({
          bottom: vi.fn().mockReturnThis(),
          right: vi.fn().mockReturnThis(),
          top: vi.fn().mockReturnThis(),
          left: vi.fn().mockReturnThis(),
          centerHorizontally: vi.fn().mockReturnThis(),
        }),
      }),
      scrollStrategies: { noop: vi.fn().mockReturnValue({}) },
    };

    mockThemeService = {
      mode: vi.fn().mockReturnValue('dark'),
      getSystemMode: vi.fn().mockReturnValue('dark'),
    };

    mockSanitizer = {
      sanitize: vi.fn().mockImplementation((_ctx: any, html: string) => html),
    };

    mockTranslate = { instant: vi.fn((key: string) => key) };

    mockPolicy = {
      allowApp: vi.fn().mockReturnValue(true),
      allowOs: vi.fn().mockReturnValue(false),
    };

    mockNotificationService = { send: vi.fn().mockResolvedValue(undefined) };

    TestBed.configureTestingModule({
      providers: [
        ToastService,
        { provide: Overlay, useValue: mockOverlay },
        { provide: DomSanitizer, useValue: mockSanitizer },
        { provide: ThemeService, useValue: mockThemeService },
        { provide: TranslateService, useValue: mockTranslate },
        { provide: NotificationPolicyService, useValue: mockPolicy },
        { provide: NotificationService, useValue: mockNotificationService },
        {
          provide: PlatformService,
          useValue: { formFactor, isPhone: computed(() => formFactor() === 'phone') },
        },
      ],
    });

    service = TestBed.inject(ToastService);
  });

  describe('placement', () => {
    it.each([
      ['desktop', '380px', 'right'],
      ['tablet', 'min(640px, calc(100vw - 32px))', 'center'],
      ['phone', 'calc(100vw - 16px)', 'center'],
    ] as const)(
      'on a %s places the toasts %s wide at the %s of the bottom',
      (factor, width, side) => {
        formFactor.set(factor);
        service.aboveBars.set(true);
        service.showText('x');
        const strategy = mockOverlay.position().global();
        expect(strategy.bottom).toHaveBeenCalledWith(TOAST_PLACEMENT[factor].bottom);
        expect(side === 'right' ? strategy.right : strategy.centerHorizontally).toHaveBeenCalled();
        expect(mockOverlay.create).toHaveBeenCalledWith(
          expect.objectContaining({ width, panelClass: 'bb-toast-overlay-pane' }),
        );
      },
    );

    it('sits at the bottom edge on a page without the torrent list bars', () => {
      formFactor.set('phone');
      service.showText('x');
      expect(mockOverlay.position().global().bottom).toHaveBeenCalledWith(TOAST_EDGE_BOTTOM);
    });

    it('moves the open overlay when the torrent list bars come and go', () => {
      service.showText('x');
      const ref = mockOverlay.create.mock.results[0].value;
      ref.updatePositionStrategy.mockClear();
      service.aboveBars.set(true);
      TestBed.tick();
      expect(ref.updatePositionStrategy).toHaveBeenCalledTimes(1);
      expect(mockOverlay.position().global().bottom).toHaveBeenLastCalledWith(
        TOAST_PLACEMENT.desktop.bottom,
      );
    });

    it('moves and resizes the open overlay when the form factor changes', () => {
      service.showText('x');
      formFactor.set('phone');
      TestBed.tick();
      const ref = mockOverlay.create.mock.results[0].value;
      expect(ref.updatePositionStrategy).toHaveBeenCalled();
      expect(ref.updateSize).toHaveBeenCalledWith({ width: 'calc(100vw - 16px)' });
    });
  });

  it('should escape & in showText()', () => {
    service.showText('a & b');
    expect(mockSanitizer.sanitize).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('&amp;'),
    );
  });

  it('should escape < and > in showText()', () => {
    service.showText('<script>alert(1)</script>');
    expect(mockSanitizer.sanitize).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('&lt;'),
    );
    expect(mockSanitizer.sanitize).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('&gt;'),
    );
  });

  it('should convert \\n to <br> in showText()', () => {
    service.showText('line1\nline2');
    expect(mockSanitizer.sanitize).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('<br>'),
    );
  });

  it('should return a non-empty string id from showText()', () => {
    const id = service.showText('hello');
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('should return a non-empty string id from showHtml()', () => {
    const id = service.showHtml('<b>bold</b>');
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('should use "dark" type for adaptive() when mode is light', () => {
    mockThemeService.mode.mockReturnValue('light');
    const showHtmlSpy = vi.spyOn(service, 'showHtml');
    service.adaptive('<b>msg</b>', 'Title');
    expect(showHtmlSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ type: 'dark' }),
    );
  });

  it('should use "light" type for adaptive() when mode is dark', () => {
    mockThemeService.mode.mockReturnValue('dark');
    const showHtmlSpy = vi.spyOn(service, 'showHtml');
    service.adaptive('<b>msg</b>', 'Title');
    expect(showHtmlSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ type: 'light' }),
    );
  });

  it('should use the translated default title for success()', () => {
    const showHtmlSpy = vi.spyOn(service, 'showHtml');
    service.success('<b>msg</b>');
    expect(showHtmlSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ title: 'general.toast.success' }),
    );
  });

  it('should use the provided title instead of the translated default', () => {
    const showHtmlSpy = vi.spyOn(service, 'showHtml');
    service.success('<b>msg</b>', 'Custom Title');
    expect(showHtmlSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ title: 'Custom Title' }),
    );
  });

  describe('phone queue', () => {
    const action = { label: 'Retry', onClick: vi.fn() };
    let overlay: ToastOverlay;
    const toastIds = () => overlay.toasts().map((t) => t.id);
    const visibleIds = () => overlay.visibleToasts().map((t) => t.id);

    beforeEach(() => {
      vi.useFakeTimers();
      overlay = TestBed.runInInjectionContext(() => new ToastOverlay());
      mockOverlay.create().attach.mockReturnValue({ instance: overlay });
      formFactor.set('phone');
    });

    afterEach(() => vi.useRealTimers());

    it('holds the timer of a toast that waits on a phone and starts it when shown', () => {
      const a = service.showText('a', { duration: 1000 });
      service.showText('b', { duration: 0 });
      service.showText('c', { duration: 0 });
      vi.advanceTimersByTime(5000);
      expect(toastIds()).toContain(a);
      service.dismiss(visibleIds().at(-1)!);
      vi.advanceTimersByTime(400);
      vi.advanceTimersByTime(999);
      expect(toastIds()).toContain(a);
      vi.advanceTimersByTime(2 + 400);
      expect(toastIds()).not.toContain(a);
    });

    it('keeps a sticky danger toast that waits, and shows it again', () => {
      const danger = service.showText('d', { type: 'danger', actions: [action] });
      service.showText('b');
      service.showText('c');
      expect(toastIds()).toContain(danger);
      expect(visibleIds()).not.toContain(danger);
      service.dismiss(visibleIds().at(-1)!);
      vi.advanceTimersByTime(400);
      expect(visibleIds()).toContain(danger);
    });

    it('a hovered toast that gets queued resumes by itself with the time it had left', () => {
      const a = service.showText('a', { duration: 1000 });
      vi.advanceTimersByTime(600);
      service.pause(a);
      service.showText('b', { duration: 0 });
      service.showText('c', { duration: 0 });
      service.dismiss(visibleIds().at(-1)!);
      vi.advanceTimersByTime(400);
      expect(visibleIds()).toContain(a);
      vi.advanceTimersByTime(399);
      expect(toastIds()).toContain(a);
      vi.advanceTimersByTime(2 + 400);
      expect(toastIds()).not.toContain(a);
    });
  });

  describe('form factor switch', () => {
    let overlay: ToastOverlay;
    const toastIds = () => overlay.toasts().map((t) => t.id);

    beforeEach(() => {
      vi.useFakeTimers();
      overlay = TestBed.runInInjectionContext(() => new ToastOverlay());
      mockOverlay.create().attach.mockReturnValue({ instance: overlay });
      formFactor.set('tablet');
    });

    afterEach(() => vi.useRealTimers());

    it('a toast that drops out of view on turning into a phone waits, and runs again on a tablet', () => {
      const a = service.showText('a', { duration: 1000 });
      service.showText('b', { duration: 0 });
      service.showText('c', { duration: 0 });
      formFactor.set('phone');
      TestBed.tick();
      vi.advanceTimersByTime(5000);
      expect(toastIds()).toContain(a);
      formFactor.set('tablet');
      TestBed.tick();
      vi.advanceTimersByTime(1000 + 400);
      expect(toastIds()).not.toContain(a);
    });
  });

  describe('notification routing', () => {
    it('derives the errors category for danger toasts', () => {
      service.danger('boom', 'Failed');
      expect(mockPolicy.allowApp).toHaveBeenCalledWith('errors');
      expect(mockPolicy.allowOs).toHaveBeenCalledWith('errors', 'Failed', 'boom');
    });

    it('derives the errors category for warning toasts', () => {
      service.warning('careful', 'Heads Up');
      expect(mockPolicy.allowApp).toHaveBeenCalledWith('errors');
    });

    it('derives the confirmations category for success and info toasts', () => {
      service.success('done', 'Saved');
      service.info('fyi', 'Note');
      expect(mockPolicy.allowApp).toHaveBeenNthCalledWith(1, 'confirmations');
      expect(mockPolicy.allowApp).toHaveBeenNthCalledWith(2, 'confirmations');
    });

    it('uses an explicit category instead of the derived one', () => {
      service.showText('Movie', {
        type: 'success',
        title: 'Download Finished',
        category: 'finished',
      });
      expect(mockPolicy.allowApp).toHaveBeenCalledWith('finished');
      expect(mockPolicy.allowOs).toHaveBeenCalledWith('finished', 'Download Finished', 'Movie');
    });

    it('shows the toast when the app channel allows it', () => {
      service.showText('hello');
      expect(mockContainer.add).toHaveBeenCalledTimes(1);
    });

    it('does not show the toast and returns an empty id when the app channel blocks it', () => {
      mockPolicy.allowApp.mockReturnValue(false);
      const id = service.showText('hello');
      expect(id).toBe('');
      expect(mockContainer.add).not.toHaveBeenCalled();
    });

    it('still sends the OS notification when the app channel blocks the toast', () => {
      mockPolicy.allowApp.mockReturnValue(false);
      mockPolicy.allowOs.mockReturnValue(true);
      service.danger('boom', 'Failed');
      expect(mockNotificationService.send).toHaveBeenCalledWith('Failed', 'boom');
    });

    it('does not send an OS notification when the OS channel blocks it', () => {
      service.danger('boom', 'Failed');
      expect(mockNotificationService.send).not.toHaveBeenCalled();
    });

    it('keeps a toast out of the OS channel when notifyOs is false, but still shows it in the app', () => {
      mockPolicy.allowOs.mockReturnValue(true);
      service.showText('retrying', { type: 'warning', title: 'Connection Issue', notifyOs: false });
      expect(mockPolicy.allowOs).not.toHaveBeenCalled();
      expect(mockNotificationService.send).not.toHaveBeenCalled();
      expect(mockContainer.add).toHaveBeenCalledTimes(1);
    });

    it('sends the message to the OS as plain text, not markup', () => {
      mockPolicy.allowOs.mockReturnValue(true);
      service.showHtml('<b>Done</b><br>now &amp; later', { title: 'T', type: 'danger' });
      expect(mockNotificationService.send).toHaveBeenCalledWith('T', 'Done\nnow & later');
    });

    it('dismissing the empty id of a blocked toast does not throw', () => {
      mockPolicy.allowApp.mockReturnValue(false);
      const id = service.showText('hello');
      expect(() => service.dismiss(id)).not.toThrow();
    });
  });

  describe('copied()', () => {
    const lastToast = () => mockContainer.add.mock.calls.at(-1)[0];

    it('titles the toast as copied and shows the value as the message', () => {
      service.copied('ubuntu-26.04.iso', 'Name');
      expect(lastToast().title).toBe('general.toast.copied-to-clipboard');
      expect(lastToast().html).toBe('ubuntu-26.04.iso');
    });

    it('escapes the value', () => {
      service.copied('<b>x</b>', 'Name');
      expect(lastToast().html).toBe('&lt;b&gt;x&lt;/b&gt;');
    });

    it('cuts a long value short', () => {
      service.copied('a'.repeat(500), 'Path');
      expect(lastToast().html).toBe('a'.repeat(200) + '…');
    });

    it('shows the field instead of a value of several lines', () => {
      service.copied('hash1\nhash2', 'Info hashes');
      expect(lastToast().html).toBe('Info hashes');
    });
  });

  describe('actions', () => {
    const action = (label: string, kind?: 'primary' | 'outline' | 'text') => ({
      label,
      kind,
      onClick: vi.fn(),
    });
    const addedToast = () => mockContainer.add.mock.calls[0][0];

    it('passes actions through to the toast', () => {
      const retry = action('Retry', 'primary');
      service.showText('boom', { type: 'danger', actions: [retry] });

      expect(addedToast().actions).toEqual([retry]);
    });

    it('keeps at most two actions', () => {
      service.showText('x', { actions: [action('a'), action('b'), action('c')] });

      expect(addedToast().actions.map((a: any) => a.label)).toEqual(['a', 'b']);
    });

    it('does not auto-dismiss a danger toast that has actions', () => {
      service.showText('boom', { type: 'danger', actions: [action('Retry')] });

      expect(addedToast().duration).toBe(0);
    });

    it('gives other toasts with actions a longer window than the plain default', () => {
      service.showText('hmm', { type: 'warning', actions: [action('Undo')] });

      expect(addedToast().duration).toBe(8000);
    });

    it('keeps the plain default for toasts without actions, including danger', () => {
      service.showText('hmm', { type: 'danger' });

      expect(addedToast().duration).toBe(6000);
    });

    it('lets an explicit duration win', () => {
      service.showText('hmm', { type: 'danger', actions: [action('Retry')], duration: 3000 });

      expect(addedToast().duration).toBe(3000);
    });

    it('danger() forwards actions and applies the no-auto-dismiss default', () => {
      service.danger('boom', 'Failed', undefined, [action('Retry')]);

      expect(addedToast().duration).toBe(0);
    });

    it('runs onDismiss when the toast is closed without an action', () => {
      vi.useFakeTimers();
      const onDismiss = vi.fn();
      const id = service.showText('boom', {
        type: 'danger',
        actions: [action('Retry')],
        onDismiss,
      });
      mockContainer.toasts = () => [{ id, onDismiss }];

      service.dismiss(id);

      expect(onDismiss).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('does not run onDismiss when an action was chosen', () => {
      vi.useFakeTimers();
      const onDismiss = vi.fn();
      const id = service.showText('boom', {
        type: 'danger',
        actions: [action('Retry')],
        onDismiss,
      });
      mockContainer.toasts = () => [{ id, onDismiss }];

      service.dismiss(id, { actionChosen: true });

      expect(onDismiss).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    it('does not run onDismiss twice for a toast that is already closing', () => {
      vi.useFakeTimers();
      const onDismiss = vi.fn();
      mockContainer.toasts = () => [{ id: 't1', onDismiss, isClosing: true }];
      service.showText('x');

      service.dismiss('t1');

      expect(onDismiss).not.toHaveBeenCalled();
      vi.useRealTimers();
    });
  });
});
