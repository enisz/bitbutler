import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { SeedingRatios } from './seeding-ratios';

const MOCK_PREFS: any = {
  max_ratio_enabled: true,
  max_ratio: 2.0,
  max_ratio_act: 0,
  max_seeding_time_enabled: true,
  max_seeding_time: 1440,
};

describe('SeedingRatios', () => {
  let component: SeedingRatios;
  let fixture: ComponentFixture<SeedingRatios>;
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
      imports: [SeedingRatios],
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

    fixture = TestBed.createComponent(SeedingRatios);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should patch form from preferences on init', () => {
    const v = component.form.getRawValue();
    expect(v.max_ratio_enabled).toBe(true);
    expect(v.max_ratio).toBe(2.0);
    expect(v.max_ratio_act).toBe(0);
    expect(v.max_seeding_time_enabled).toBe(true);
    expect(v.max_seeding_time).toBe(1440);
  });

  it('should disable max_ratio but keep the action while the seeding time limit is on', () => {
    component.form.controls.max_ratio_enabled.setValue(false);
    expect(component.form.controls.max_ratio.disabled).toBe(true);
    expect(component.form.controls.max_ratio_act.disabled).toBe(false);
  });

  it('should disable the action only once both limits are off', () => {
    component.form.controls.max_ratio_enabled.setValue(false);
    component.form.controls.max_seeding_time_enabled.setValue(false);
    expect(component.form.controls.max_ratio_act.disabled).toBe(true);

    component.form.controls.max_seeding_time_enabled.setValue(true);
    expect(component.form.controls.max_ratio_act.disabled).toBe(false);
  });

  it('should disable max_seeding_time when max_seeding_time_enabled is false', () => {
    component.form.controls.max_seeding_time_enabled.setValue(false);
    expect(component.form.controls.max_seeding_time.disabled).toBe(true);
  });

  it('changing a field sends only that preference via setPreferences', async () => {
    const enabled = component.form.controls.max_ratio_enabled.value;
    component.form.controls.max_ratio_enabled.setValue(!enabled);
    await flush();

    expect(qbMock.app.setPreferences).toHaveBeenCalledExactlyOnceWith('server-1', {
      max_ratio_enabled: !enabled,
      // qBittorrent would take a missing value for 0.
      max_ratio: 2,
    });
  });

  it('number fields save on blur', () => {
    expect(component.form.controls.max_ratio.updateOn).toBe('blur');
    expect(component.form.controls.max_seeding_time.updateOn).toBe('blur');
  });

  it('a failed request reverts the field and shows the error toast', async () => {
    const before = component.form.controls.max_ratio_enabled.value;
    qbMock.app.setPreferences.mockRejectedValueOnce(new Error('nope'));

    component.form.controls.max_ratio_enabled.setValue(!before);
    await flush();

    expect(component.form.controls.max_ratio_enabled.value).toBe(before);
    expect(toastMock.danger).toHaveBeenCalled();
  });

  it('sends the switch along with a changed value, which qBittorrent ignores alone', async () => {
    component.form.controls.max_ratio.setValue(3);
    await flush();

    expect(qbMock.app.setPreferences).toHaveBeenCalledExactlyOnceWith('server-1', {
      max_ratio_enabled: true,
      max_ratio: 3,
    });
  });

  it('starts from a usable value when a limit that was off is switched on', async () => {
    stateServiceMock.preferences.set({
      ...MOCK_PREFS,
      max_ratio_enabled: false,
      max_ratio: -1,
      max_seeding_time_enabled: false,
      max_seeding_time: -1,
    });
    component = TestBed.createComponent(SeedingRatios).componentInstance;
    component.ngOnInit();

    component.form.controls.max_ratio_enabled.setValue(true);
    await flush();
    expect(qbMock.app.setPreferences).toHaveBeenLastCalledWith('server-1', {
      max_ratio_enabled: true,
      max_ratio: 1,
    });

    component.form.controls.max_seeding_time_enabled.setValue(true);
    await flush();
    expect(qbMock.app.setPreferences).toHaveBeenLastCalledWith('server-1', {
      max_seeding_time_enabled: true,
      max_seeding_time: 1440,
    });
  });

  it('never sends a negative limit', async () => {
    component.form.controls.max_ratio.setValue(-1);
    await flush();

    expect(qbMock.app.setPreferences).not.toHaveBeenCalled();
  });
});
