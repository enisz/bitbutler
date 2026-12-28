import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import {
  DEFAULT_STATUS_BAR_SETTINGS,
  StatusBarSettings,
} from '../../../models/status-bar-settings.model';
import { ConfirmService } from '../../../services/confirm.service';
import { PlatformService } from '../../../services/platform.service';
import { StatusBarSettingsService } from '../../../services/status-bar-settings.service';
import { ToastService } from '../../../services/toast.service';
import { StatusBar } from './status-bar';

describe('StatusBar', () => {
  let component: StatusBar;
  let fixture: ComponentFixture<StatusBar>;

  const confirm = vi.fn();
  let toastMock: { danger: ReturnType<typeof vi.fn> };
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));
  let statusBarServiceMock: {
    asObservable: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let statusBarSettings$: Subject<StatusBarSettings>;
  const isTouch = signal(false);

  beforeEach(async () => {
    isTouch.set(false);
    confirm.mockReset().mockResolvedValue(true);
    toastMock = { danger: vi.fn() };
    statusBarSettings$ = new Subject<StatusBarSettings>();
    statusBarServiceMock = {
      asObservable: vi.fn(() => statusBarSettings$.asObservable()),
      save: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [StatusBar],
      providers: [
        { provide: ConfirmService, useValue: { confirm } },
        { provide: StatusBarSettingsService, useValue: statusBarServiceMock },
        { provide: ToastService, useValue: toastMock },
        { provide: PlatformService, useValue: { isTouch, isPhone: signal(false) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusBar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('drop', () => {
    it('should reorder items when dragged within the same container', () => {
      component.left = [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ];
      const container = { data: component.left } as any;
      component.drop({
        previousContainer: container,
        container,
        previousIndex: 0,
        currentIndex: 2,
      } as any);
      expect(component.left[0].id).toBe('b');
      expect(component.left[1].id).toBe('c');
      expect(component.left[2].id).toBe('a');
    });

    it('should transfer an item between containers', () => {
      component.left = [{ id: 'a', label: 'A' }];
      component.right = [{ id: 'b', label: 'B' }];
      component.drop({
        previousContainer: { data: component.left } as any,
        container: { data: component.right } as any,
        previousIndex: 0,
        currentIndex: 0,
      } as any);
      expect(component.right[0].id).toBe('a');
      expect(component.left).toHaveLength(0);
    });

    it('reordering saves on drop', async () => {
      statusBarSettings$.next({ available: [], left: ['ratio', 'nodes'], right: [] });
      const container = { data: component.left } as any;
      component.drop({
        previousContainer: container,
        container,
        previousIndex: 0,
        currentIndex: 1,
      } as any);
      await flush();

      expect(statusBarServiceMock.save).toHaveBeenCalledWith(
        expect.objectContaining({ left: ['nodes', 'ratio'] }),
      );
    });

    it('a failed save puts the widgets back and shows the error toast', async () => {
      statusBarSettings$.next({ available: [], left: ['ratio', 'nodes'], right: [] });
      statusBarServiceMock.save.mockRejectedValueOnce(new Error('disk full'));

      component.move(component.left, 1, -1);
      await flush();

      expect(component.left.map((w) => w.id)).toEqual(['ratio', 'nodes']);
      expect(toastMock.danger).toHaveBeenCalledWith(
        'disk full',
        'general.toast.save-setting-failed-title',
      );
    });
  });

  describe('touch ordering', () => {
    const letters = () => [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ];
    const ids = () => component.left.map((w) => w.id);

    it('moves an item up and saves', () => {
      component.left = letters();
      component.move(component.left, 1, -1);
      expect(ids()).toEqual(['b', 'a', 'c']);
    });

    it('moves an item down', () => {
      component.left = letters();
      component.move(component.left, 1, 1);
      expect(ids()).toEqual(['a', 'c', 'b']);
    });

    it('delays the drag start by 300 ms on touch only', () => {
      expect(component.dragStartDelay()).toBe(0);
      isTouch.set(true);
      expect(component.dragStartDelay()).toBe(300);
    });

    it('shows the move buttons on touch only, disabled at the ends', () => {
      statusBarSettings$.next({ available: [], left: ['ratio', 'nodes'], right: [] });
      component.left = letters();
      const buttons = (dir: string) =>
        Array.from(
          fixture.nativeElement.querySelectorAll(`[data-testid="move-${dir}"]`),
        ) as HTMLButtonElement[];
      fixture.detectChanges();
      expect(buttons('up')).toHaveLength(0);

      isTouch.set(true);
      fixture.detectChanges();
      expect(buttons('up')[0].disabled).toBe(true);
      expect(buttons('up')[1].disabled).toBe(false);
      expect(buttons('down').at(-1)!.disabled).toBe(true);
    });
  });

  describe('restore layout', () => {
    beforeEach(() => {
      statusBarSettings$.next({
        available: ['selection'],
        left: ['connection-status'],
        right: ['download-speed'],
      });
      fixture.detectChanges();
    });

    const button = () =>
      fixture.nativeElement.querySelector('[data-testid="restore-layout"]') as HTMLButtonElement;

    it('sits in the widgets card and, once confirmed, restores the default layout', async () => {
      button().click();
      await flush();

      expect(confirm).toHaveBeenCalledWith(
        'pages.settings.tab.status-bar.restore-layout.confirm-title',
        'pages.settings.tab.status-bar.restore-layout.confirm-message',
        'pages.settings.tab.status-bar.restore-layout.label',
      );
      expect(component.available.map((w) => w.id)).toEqual(DEFAULT_STATUS_BAR_SETTINGS.available);
      expect(component.left.map((w) => w.id)).toEqual(DEFAULT_STATUS_BAR_SETTINGS.left);
      expect(component.right.map((w) => w.id)).toEqual(DEFAULT_STATUS_BAR_SETTINGS.right);
    });

    it('changes nothing when not confirmed', async () => {
      confirm.mockResolvedValue(false);

      button().click();
      await flush();

      expect(component.left.map((w) => w.id)).toEqual(['connection-status']);
      expect(statusBarServiceMock.save).not.toHaveBeenCalled();
    });

    it('saves the restored layout', async () => {
      button().click();
      await flush();

      expect(statusBarServiceMock.save).toHaveBeenCalledOnce();
    });
  });

  describe('settings reconciliation', () => {
    it('should append a known widget id missing from the stored settings into available', () => {
      statusBarSettings$.next({
        available: ['selection', 'alltime-down', 'alltime-up'],
        left: ['connection-status', 'nodes', 'ratio', 'global-down', 'global-up'],
        right: ['download-speed', 'upload-speed', 'free-space', 'polling-indicator'],
      });
      fixture.detectChanges();

      expect(component.available.some((w) => w.id === 'alltime-ratio')).toBe(true);
    });

    it('should not duplicate a widget already placed in left or right', () => {
      statusBarSettings$.next({
        available: ['selection'],
        left: ['connection-status', 'nodes', 'ratio', 'global-down', 'global-up', 'alltime-ratio'],
        right: ['download-speed', 'upload-speed', 'free-space', 'polling-indicator'],
      });
      fixture.detectChanges();

      expect(component.available.filter((w) => w.id === 'alltime-ratio')).toHaveLength(0);
      expect(component.left.some((w) => w.id === 'alltime-ratio')).toBe(true);
    });
  });
});
