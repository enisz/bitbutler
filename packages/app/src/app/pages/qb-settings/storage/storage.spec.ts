import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { Storage } from './storage';

const MOCK_PREFS: any = {
  save_path: '/mnt/storage',
  temp_path_enabled: true,
  temp_path: '/mnt/tmp',
  incomplete_files_ext: true,
  torrent_content_layout: 'Subfolder',
  auto_tmm_enabled: false,
  torrent_changed_tmm_enabled: true,
  category_changed_tmm_enabled: false,
  save_path_changed_tmm_enabled: true,
};

describe('Storage', () => {
  let component: Storage;
  let fixture: ComponentFixture<Storage>;
  let qbServiceMock: { app: { setPreferences: ReturnType<typeof vi.fn> } };
  let toastMock: { danger: ReturnType<typeof vi.fn> };
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));
  let stateServiceMock: {
    preferences: ReturnType<typeof signal<any>>;
    setPreferences: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    toastMock = { danger: vi.fn() };
    stateServiceMock = {
      preferences: signal(MOCK_PREFS),
      setPreferences: vi.fn(),
    };

    qbServiceMock = { app: { setPreferences: vi.fn().mockResolvedValue(undefined) } };

    await TestBed.configureTestingModule({
      imports: [Storage],
      providers: [
        { provide: QbSettingsStateService, useValue: stateServiceMock },
        { provide: QbService, useValue: qbServiceMock },
        { provide: ToastService, useValue: toastMock },
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(Storage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should patch form from preferences on init', () => {
    const v = component.form.getRawValue();
    expect(v.save_path).toBe('/mnt/storage');
    expect(v.temp_path_enabled).toBe(true);
    expect(v.temp_path).toBe('/mnt/tmp');
    expect(v.incomplete_files_ext).toBe(true);
    expect(v.torrent_content_layout).toBe('Subfolder');
  });

  it('should patch the TMM form controls from preferences on init', () => {
    const v = component.form.getRawValue();
    expect(v.auto_tmm_enabled).toBe(false);
    expect(v.torrent_changed_tmm_enabled).toBe(true);
    expect(v.category_changed_tmm_enabled).toBe(false);
    expect(v.save_path_changed_tmm_enabled).toBe(true);
  });

  it('sends a changed TMM preference under its own name', async () => {
    component.form.controls.category_changed_tmm_enabled.setValue(true);
    await flush();

    expect(qbServiceMock.app.setPreferences).toHaveBeenCalledExactlyOnceWith('server-1', {
      category_changed_tmm_enabled: true,
    });
  });

  it('should disable temp_path when temp_path_enabled is false', () => {
    component.form.controls.temp_path_enabled.setValue(false);
    expect(component.form.controls.temp_path.disabled).toBe(true);
  });

  it('should enable temp_path when temp_path_enabled is true', () => {
    component.form.controls.temp_path_enabled.setValue(false);
    component.form.controls.temp_path_enabled.setValue(true);
    expect(component.form.controls.temp_path.enabled).toBe(true);
  });

  it('should expose hasTempPath as true when temp_path_enabled is in prefs', () => {
    expect(component.hasTempPath()).toBe(true);
  });

  it('should expose hasContentLayout as true when torrent_content_layout is in prefs', () => {
    expect(component.hasContentLayout()).toBe(true);
  });

  it('should expose hasContentLayout as false when torrent_content_layout is not in prefs', () => {
    stateServiceMock.preferences.set({ save_path: '/tmp' });
    expect(component.hasContentLayout()).toBe(false);
  });

  it('changing a field sends only that preference via setPreferences', async () => {
    component.form.controls.save_path.setValue('/elsewhere');
    await flush();

    expect(qbServiceMock.app.setPreferences).toHaveBeenCalledExactlyOnceWith('server-1', {
      save_path: '/elsewhere',
    });
  });

  it('text fields save on blur', () => {
    expect(component.form.controls.save_path.updateOn).toBe('blur');
    expect(component.form.controls.temp_path.updateOn).toBe('blur');
  });

  it('never sends an empty save path', async () => {
    component.form.controls.save_path.setValue('');
    await flush();

    expect(qbServiceMock.app.setPreferences).not.toHaveBeenCalled();
  });

  it('a failed request reverts the field and shows the error toast', async () => {
    const before = component.form.controls.save_path.value;
    qbServiceMock.app.setPreferences.mockRejectedValueOnce(new Error('nope'));

    component.form.controls.save_path.setValue('/elsewhere');
    await flush();

    expect(component.form.controls.save_path.value).toBe(before);
    expect(toastMock.danger).toHaveBeenCalled();
  });
});
