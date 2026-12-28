import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Toast } from '../../models/toast.model';
import { PlatformService } from '../../services/platform.service';
import { ToastService } from '../../services/toast.service';
import { ToastOverlay } from './toast-overlay';

describe('ToastOverlay', () => {
  let component: ToastOverlay;
  let fixture: ComponentFixture<ToastOverlay>;
  let mockToastService: Partial<ToastService>;
  const isPhone = signal(false);

  const makeToast = (id: string, type: Toast['type'] = 'success'): Toast => ({
    id,
    type,
    title: `Title ${id}`,
    html: `<p>Message ${id}</p>`,
    duration: 3000,
    isClosing: false,
  });

  beforeEach(async () => {
    isPhone.set(false);
    mockToastService = {
      dismiss: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ToastOverlay],
      providers: [
        { provide: ToastService, useValue: mockToastService },
        { provide: PlatformService, useValue: { isPhone } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ToastOverlay);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lays out a compact toast: icon, title over message, close, actions below', () => {
    component.add({ ...makeToast('a', 'danger'), actions: [{ label: 'Retry', onClick: vi.fn() }] });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement.querySelector('.bb-toast');
    expect(el.querySelector('.bb-toast-header')).toBeNull();
    expect(el.querySelector(':scope > .bb-toast-type-icon')).not.toBeNull();
    expect(el.querySelector(':scope > .bb-toast-text > .bb-toast-title')?.textContent).toContain(
      'Title a',
    );
    expect(el.querySelector(':scope > .bb-toast-text > .bb-toast-body')).not.toBeNull();
    expect(el.querySelector(':scope > .bb-toast-close')).not.toBeNull();
    expect(el.querySelector(':scope > .bb-toast-actions .bb-toast-action')).not.toBeNull();
  });

  describe('visible toasts', () => {
    const ids = () => component.visibleToasts().map((t) => t.id);

    it('shows every toast off a phone', () => {
      ['a', 'b', 'c'].forEach((id) => component.add(makeToast(id)));
      expect(ids()).toEqual(['a', 'b', 'c']);
    });

    it('shows the newest 3 open toasts on a phone, and the closing ones until they leave', () => {
      isPhone.set(true);
      ['a', 'b', 'c', 'd'].forEach((id) => component.add(makeToast(id)));
      expect(ids()).toEqual(['b', 'c', 'd']);
      component.beginDismiss('d');
      expect(ids()).toEqual(['a', 'b', 'c', 'd']);
      component.remove('d');
      expect(ids()).toEqual(['a', 'b', 'c']);
    });

    it('renders only the visible toasts', () => {
      isPhone.set(true);
      ['a', 'b', 'c', 'd'].forEach((id) => component.add(makeToast(id)));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.bb-toast')).toHaveLength(3);
    });
  });

  it('pulses a toast each time it is shown again', () => {
    component.add(makeToast('a'));
    fixture.detectChanges();
    const el = () => fixture.nativeElement.querySelector('.bb-toast') as HTMLElement;
    expect(el().className).not.toContain('bb-toast--pulse');
    component.repeat('a');
    fixture.detectChanges();
    expect(el().classList).toContain('bb-toast--pulse-a');
    component.repeat('a');
    fixture.detectChanges();
    expect(el().classList).toContain('bb-toast--pulse-b');
    expect(el().classList).not.toContain('bb-toast--pulse-a');
  });

  it('should start with no toasts', () => {
    expect(component.toasts()).toHaveLength(0);
  });

  describe('add', () => {
    it('should append a toast to the list', () => {
      component.add(makeToast('t1'));
      expect(component.toasts()).toHaveLength(1);
      expect(component.toasts()[0].id).toBe('t1');
    });

    it('should append multiple toasts', () => {
      component.add(makeToast('t1'));
      component.add(makeToast('t2'));
      expect(component.toasts()).toHaveLength(2);
    });
  });

  describe('remove', () => {
    it('should remove the toast with the given id', () => {
      component.add(makeToast('t1'));
      component.add(makeToast('t2'));
      component.remove('t1');
      expect(component.toasts()).toHaveLength(1);
      expect(component.toasts()[0].id).toBe('t2');
    });

    it('should not throw when removing a non-existent id', () => {
      expect(() => component.remove('unknown')).not.toThrow();
    });
  });

  describe('beginDismiss', () => {
    it('should mark the toast with isClosing = true', () => {
      component.add(makeToast('t1'));
      component.beginDismiss('t1');
      expect(component.toasts()[0].isClosing).toBe(true);
    });

    it('should not affect other toasts', () => {
      component.add(makeToast('t1'));
      component.add(makeToast('t2'));
      component.beginDismiss('t1');
      expect(component.toasts()[1].isClosing).toBe(false);
    });
  });

  describe('dismiss', () => {
    it('should delegate to the toast service', () => {
      component.dismiss('t1');
      expect(mockToastService.dismiss).toHaveBeenCalledWith('t1');
    });
  });

  describe('onEnter / onLeave', () => {
    it('should pause the timer via toast service', () => {
      component.onEnter('t1');
      expect(mockToastService.pause).toHaveBeenCalledWith('t1');
    });

    it('should resume the timer via toast service', () => {
      component.onLeave('t1');
      expect(mockToastService.resume).toHaveBeenCalledWith('t1');
    });
  });

  describe('iconFor', () => {
    it('should return an icon for each toast type', () => {
      const types: Toast['type'][] = [
        'primary',
        'secondary',
        'success',
        'danger',
        'warning',
        'info',
        'light',
        'dark',
      ];
      for (const type of types) {
        expect(component.iconFor(type)).toBeDefined();
      }
    });
  });

  describe('actions', () => {
    const withActions = (onClick = vi.fn()): Toast => ({
      ...makeToast('t1', 'danger'),
      actions: [
        { label: 'Details', kind: 'text', onClick: vi.fn() },
        { label: 'Retry', kind: 'primary', onClick },
      ],
    });
    const buttons = () =>
      Array.from<HTMLButtonElement>(
        fixture.nativeElement.querySelectorAll('.bb-toast-actions button'),
      );

    it('renders no action row for a toast without actions', () => {
      component.add(makeToast('t1'));
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.bb-toast-actions')).toBeNull();
    });

    it('renders one button per action, in order, with its kind as a class', () => {
      component.add(withActions());
      fixture.detectChanges();

      expect(buttons().map((b) => b.textContent?.trim())).toEqual(['Details', 'Retry']);
      expect(buttons()[0].classList).toContain('bb-toast-action-text');
      expect(buttons()[1].classList).toContain('bb-toast-action-primary');
    });

    it('defaults an action without a kind to outline', () => {
      component.add({ ...makeToast('t1'), actions: [{ label: 'Go', onClick: vi.fn() }] });
      fixture.detectChanges();

      expect(buttons()[0].classList).toContain('bb-toast-action-outline');
    });

    it('runs the action and dismisses the toast without treating it as a plain close', () => {
      const onClick = vi.fn();
      component.add(withActions(onClick));
      fixture.detectChanges();

      buttons()[1].click();

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(mockToastService.dismiss).toHaveBeenCalledWith('t1', { actionChosen: true });
    });

    it('uses role=alert for danger toasts and role=status otherwise', () => {
      component.add(makeToast('t1', 'danger'));
      component.add(makeToast('t2', 'success'));
      fixture.detectChanges();

      const roles = Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll('.bb-toast'),
      ).map((e) => e.getAttribute('role'));
      expect(roles).toEqual(['alert', 'status']);
    });
  });
});
