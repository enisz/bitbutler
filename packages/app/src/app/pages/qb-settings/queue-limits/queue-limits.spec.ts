import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QueueLimits } from './queue-limits';

const MOCK_PREFS: any = {
  queueing_enabled: true,
  max_active_downloads: 5,
  max_active_uploads: 10,
  max_active_torrents: 20,
  add_to_top_of_queue: false,
};

describe('QueueLimits', () => {
  let component: QueueLimits;
  let fixture: ComponentFixture<QueueLimits>;
  let toastMock: { danger: ReturnType<typeof vi.fn> };
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));
  let qbMock: { app: { setPreferences: ReturnType<typeof vi.fn> } };
  let stateServiceMock: {
    preferences: ReturnType<typeof signal<any>>;
    setPreferences: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    toastMock = { danger: vi.fn() };
    qbMock = { app: { setPreferences: vi.fn().mockResolvedValue(undefined) } };
    stateServiceMock = {
      preferences: signal(MOCK_PREFS),
      setPreferences: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [QueueLimits],
      providers: [
        { provide: QbSettingsStateService, useValue: stateServiceMock },
        {
          provide: QbService,
          useValue: qbMock,
        },
        { provide: ToastService, useValue: toastMock },
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(QueueLimits);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should patch form from preferences on init', () => {
    const v = component.form.getRawValue();
    expect(v.queueing_enabled).toBe(true);
    expect(v.max_active_downloads).toBe(5);
    expect(v.max_active_uploads).toBe(10);
    expect(v.max_active_torrents).toBe(20);
    expect(v.add_to_top_of_queue).toBe(false);
  });

  it('should disable active-count fields when queueing_enabled is false', () => {
    component.form.controls.queueing_enabled.setValue(false);
    expect(component.form.controls.max_active_downloads.disabled).toBe(true);
    expect(component.form.controls.max_active_uploads.disabled).toBe(true);
    expect(component.form.controls.max_active_torrents.disabled).toBe(true);
  });

  it('should expose hasAddToTop as true when add_to_top_of_queue is in prefs', () => {
    expect(component.hasAddToTop()).toBe(true);
  });

  it('should expose hasAddToTop as false when add_to_top_of_queue is not in prefs', () => {
    stateServiceMock.preferences.set({ queueing_enabled: false });
    expect(component.hasAddToTop()).toBe(false);
  });

  it('changing a field sends only that preference via setPreferences', async () => {
    component.form.controls.queueing_enabled.setValue(true);
    component.form.controls.max_active_downloads.setValue(42);
    await flush();

    expect(qbMock.app.setPreferences.mock.calls.at(-1)![1]).toHaveProperty(
      'max_active_downloads',
      42,
    );
    expect(qbMock.app.setPreferences.mock.calls.at(-1)![1]).not.toHaveProperty(
      'max_active_uploads',
    );
  });

  it('number fields save on blur', () => {
    for (const name of ['max_active_downloads', 'max_active_uploads', 'max_active_torrents']) {
      expect(component.form.get(name)!.updateOn).toBe('blur');
    }
  });

  it.each([null, -2])('never sends %s as a queue limit', async (value) => {
    component.form.controls.queueing_enabled.setValue(true);
    await flush();
    qbMock.app.setPreferences.mockClear();

    component.form.controls.max_active_downloads.setValue(value as number);
    await flush();

    expect(qbMock.app.setPreferences).not.toHaveBeenCalled();
  });

  it('a failed request reverts the field and shows the error toast', async () => {
    const before = component.form.controls.queueing_enabled.value;
    qbMock.app.setPreferences.mockRejectedValueOnce(new Error('nope'));

    component.form.controls.queueing_enabled.setValue(!before);
    await flush();

    expect(component.form.controls.queueing_enabled.value).toBe(before);
    expect(toastMock.danger).toHaveBeenCalled();
  });

  it('accepts the stored -1 (unlimited) and keeps saving', async () => {
    stateServiceMock.preferences.set({ ...MOCK_PREFS, max_active_uploads: -1 });
    fixture = TestBed.createComponent(QueueLimits);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.form.controls.max_active_uploads.valid).toBe(true);
  });
});
