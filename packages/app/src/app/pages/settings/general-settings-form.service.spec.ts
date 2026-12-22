import { TestBed } from '@angular/core/testing';
import { DEFAULT_GENERAL_SETTINGS, GeneralSettings } from '../../models/general-settings.model';
import { DateFormatService } from '../../services/date-format.service';
import { GeneralSettingsService } from '../../services/general-settings.service';
import { ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';
import { GeneralSettingsFormService } from './general-settings-form.service';
import { SettingsStateService } from './settings-state.service';

describe('GeneralSettingsFormService', () => {
  let service: GeneralSettingsFormService;
  let stateMock: { registerPaneActions: ReturnType<typeof vi.fn> };
  let toastMock: { danger: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };
  let setLoginItem: ReturnType<typeof vi.fn>;
  let settingsServiceMock: {
    load: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let dateFormatMock: { applyFromSettings: ReturnType<typeof vi.fn> };
  let themeMock: { applyFromSettings: ReturnType<typeof vi.fn> };
  let persisted: GeneralSettings;

  const configure = () =>
    TestBed.configureTestingModule({
      providers: [
        GeneralSettingsFormService,
        { provide: SettingsStateService, useValue: stateMock },
        { provide: GeneralSettingsService, useValue: settingsServiceMock },
        { provide: DateFormatService, useValue: dateFormatMock },
        { provide: ThemeService, useValue: themeMock },
        { provide: ToastService, useValue: toastMock },
      ],
    });

  beforeEach(async () => {
    persisted = structuredClone(DEFAULT_GENERAL_SETTINGS);
    stateMock = { registerPaneActions: vi.fn() };
    toastMock = { danger: vi.fn(), success: vi.fn() };
    setLoginItem = vi.fn().mockResolvedValue(undefined);
    (window as any).bitbutler.electron.setLoginItem = setLoginItem;
    settingsServiceMock = {
      load: vi.fn().mockImplementation(() => Promise.resolve(structuredClone(persisted))),
      save: vi.fn().mockResolvedValue(undefined),
    };
    dateFormatMock = { applyFromSettings: vi.fn() };
    themeMock = { applyFromSettings: vi.fn() };

    configure();
    service = TestBed.inject(GeneralSettingsFormService);
    await service.load();
  });

  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  it('is not loaded before load() resolves and loaded afterwards', async () => {
    TestBed.resetTestingModule();
    configure();
    const fresh = TestBed.inject(GeneralSettingsFormService);
    expect(fresh.loaded()).toBe(false);

    await fresh.load();

    expect(fresh.loaded()).toBe(true);
  });

  describe('instant save', () => {
    it('loading the stored values saves nothing', async () => {
      persisted.appearance.family = 'aurora';

      await service.load();
      await flush();

      expect(service.form.getRawValue().appearance.family).toBe('aurora');
      expect(settingsServiceMock.save).not.toHaveBeenCalled();
    });

    it('changing a switch saves immediately', async () => {
      service.form.controls.behavior.controls.automaticUpdate.setValue(false);
      await flush();

      expect(settingsServiceMock.save).toHaveBeenCalledOnce();
      expect(settingsServiceMock.save.mock.calls[0][0].behavior.automaticUpdate).toBe(false);
    });

    it('a text field saves on blur', () => {
      const customPattern = service.form.controls.dateFormat.controls.customPattern;
      expect(customPattern.updateOn).toBe('blur');
    });

    it('applies only the side effects of the changed section', async () => {
      service.form.controls.dateFormat.controls.preset.setValue('custom');
      await flush();

      expect(dateFormatMock.applyFromSettings).toHaveBeenCalledOnce();
      expect(themeMock.applyFromSettings).not.toHaveBeenCalled();
      expect(setLoginItem).not.toHaveBeenCalled();
    });

    it('applies the theme and the login item when those change', async () => {
      service.form.controls.appearance.controls.family.setValue('aurora');
      service.form.controls.startup.controls.openAtLogin.setValue(true);
      await flush();

      expect(themeMock.applyFromSettings).toHaveBeenCalledWith('aurora', 'system');
      expect(setLoginItem).toHaveBeenCalledWith({ openAtLogin: true });
    });

    it('a failed save reverts and shows the error toast', async () => {
      settingsServiceMock.save.mockRejectedValueOnce(new Error('disk full'));

      service.form.controls.behavior.controls.automaticUpdate.setValue(false);
      await flush();

      expect(service.form.controls.behavior.controls.automaticUpdate.value).toBe(true);
      expect(toastMock.danger).toHaveBeenCalledWith(
        'disk full',
        'general.toast.save-setting-failed-title',
      );
    });

    it('no success toast is shown', async () => {
      service.form.controls.behavior.controls.automaticUpdate.setValue(false);
      await flush();

      expect(toastMock.success).not.toHaveBeenCalled();
    });
  });

  it('keeps startMinimized disabled until openAtLogin is on', () => {
    const { openAtLogin, startMinimized } = service.form.controls.startup.controls;

    expect(startMinimized.disabled).toBe(true);
    openAtLogin.setValue(true);
    expect(startMinimized.enabled).toBe(true);
    openAtLogin.setValue(false);
    expect(startMinimized.disabled).toBe(true);
    expect(startMinimized.value).toBe(false);
  });

  describe('startup form controls', () => {
    it('startMinimized is disabled when openAtLogin is false', () => {
      service.form.controls.startup.controls.openAtLogin.setValue(false);
      expect(service.form.controls.startup.controls.startMinimized.disabled).toBe(true);
    });

    it('startMinimized is enabled when openAtLogin is true', () => {
      service.form.controls.startup.controls.openAtLogin.setValue(true);
      expect(service.form.controls.startup.controls.startMinimized.enabled).toBe(true);
    });
  });

  describe('behavior form controls', () => {
    it('deleteTorrentFileOnDuplicate is enabled by default because deleteTorrentFile defaults to true', () => {
      expect(service.form.controls.behavior.controls.deleteTorrentFileOnDuplicate.enabled).toBe(
        true,
      );
    });

    it('deleteTorrentFileOnDuplicate is disabled and forced to false when deleteTorrentFile is turned off', () => {
      const behaviorGroup = service.form.controls.behavior;
      behaviorGroup.controls.deleteTorrentFileOnDuplicate.setValue(true);

      behaviorGroup.controls.deleteTorrentFile.setValue(false);

      expect(behaviorGroup.controls.deleteTorrentFileOnDuplicate.value).toBe(false);
      expect(behaviorGroup.controls.deleteTorrentFileOnDuplicate.disabled).toBe(true);
    });

    it('deleteTorrentFileOnDuplicate is re-enabled, staying false, when deleteTorrentFile is turned back on', () => {
      const behaviorGroup = service.form.controls.behavior;
      behaviorGroup.controls.deleteTorrentFile.setValue(false);

      behaviorGroup.controls.deleteTorrentFile.setValue(true);

      expect(behaviorGroup.controls.deleteTorrentFileOnDuplicate.enabled).toBe(true);
      expect(behaviorGroup.controls.deleteTorrentFileOnDuplicate.value).toBe(false);
    });
  });

  describe('notification form controls', () => {
    const os = () => service.form.controls.notifications.controls.os;
    const app = () => service.form.controls.notifications.controls.app;

    it('enables every OS and app control by default', () => {
      expect(Object.values(os().controls).every((c) => c.enabled)).toBe(true);
      expect(Object.values(app().controls).every((c) => c.enabled)).toBe(true);
    });

    it('disables the OS children but keeps their values when the OS master switch is turned off', () => {
      os().controls.enabled.setValue(false);

      expect(os().controls.onlyWhenMinimized.disabled).toBe(true);
      expect(os().controls.finished.disabled).toBe(true);
      expect(os().controls.errors.disabled).toBe(true);
      expect(os().controls.updates.disabled).toBe(true);
      expect(os().controls.enabled.enabled).toBe(true);
      expect(os().getRawValue().finished).toBe(true);
    });

    it('re-enables the OS children when the OS master switch is turned back on', () => {
      os().controls.enabled.setValue(false);
      os().controls.enabled.setValue(true);

      expect(os().controls.errors.enabled).toBe(true);
    });

    it('disables the app children, including the position, but keeps their values when the app master switch is turned off', () => {
      app().controls.position.setValue('top-left');
      app().controls.enabled.setValue(false);

      expect(app().controls.position.disabled).toBe(true);
      expect(app().controls.confirmations.disabled).toBe(true);
      expect(app().getRawValue().position).toBe('top-left');
      expect(app().getRawValue().confirmations).toBe(true);
    });

    it('does not let the OS master switch affect the app controls', () => {
      os().controls.enabled.setValue(false);
      expect(app().controls.finished.enabled).toBe(true);
    });
  });

  describe('restore defaults', () => {
    const restore = (paneId: string) =>
      (
        stateMock.registerPaneActions.mock.calls.find(([id]) => id === paneId)![1] as {
          restoreDefaults: () => void;
        }
      ).restoreDefaults();

    it('restores only the sections of its own pane and saves them', async () => {
      persisted.appearance.family = 'aurora';
      persisted.startup.openAtLogin = true;
      await service.load();

      restore('appearance');
      await flush();

      expect(service.form.getRawValue().appearance.family).toBe('bitbutler');
      expect(service.form.getRawValue().startup.openAtLogin).toBe(true);
      expect(settingsServiceMock.save.mock.calls[0][0].appearance.family).toBe('bitbutler');
    });

    it('re-enables a switched-off notification group when its defaults come back', async () => {
      persisted.notifications.os.enabled = false;
      await service.load();

      restore('notifications');

      expect(service.form.controls.notifications.controls.os.controls.finished.enabled).toBe(true);
    });
  });
});
