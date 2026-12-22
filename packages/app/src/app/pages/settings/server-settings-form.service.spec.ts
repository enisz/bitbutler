import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { QbService } from '../../services/qb.service';
import { ServerSettingsService } from '../../services/server-settings.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { ServerSettingsFormService } from './server-settings-form.service';
import { SettingsStateService } from './settings-state.service';

describe('ServerSettingsFormService', () => {
  let service: ServerSettingsFormService;
  let currentServerId: ReturnType<typeof signal<string | null>>;
  let stateMock: { registerPaneActions: ReturnType<typeof vi.fn> };
  let toastMock: { danger: ReturnType<typeof vi.fn> };
  let serverSettingsMock: {
    reload: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };

  const settings = (foreground: number) => ({
    polling: { foreground, background: 5000 },
    pathMappings: [{ remote: '/downloads', local: 'C:\\dl' }],
  });

  const flush = async () => {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(async () => {
    currentServerId = signal<string | null>('s1');
    stateMock = { registerPaneActions: vi.fn() };
    toastMock = { danger: vi.fn() };
    serverSettingsMock = {
      reload: vi.fn().mockResolvedValue(settings(2000)),
      save: vi.fn().mockResolvedValue(undefined),
    };

    TestBed.configureTestingModule({
      providers: [
        ServerSettingsFormService,
        { provide: SettingsStateService, useValue: stateMock },
        { provide: ServerSettingsService, useValue: serverSettingsMock },
        { provide: ServerStoreService, useValue: { currentServerId } },
        { provide: ToastService, useValue: toastMock },
        {
          provide: QbService,
          useValue: { app: { preferences: vi.fn().mockResolvedValue({ save_path: '/data' }) } },
        },
      ],
    });
    service = TestBed.inject(ServerSettingsFormService);
    await flush();
  });

  it('loads the polling intervals and path mappings into the form', () => {
    expect(service.loaded()).toBe(true);
    expect(service.form.controls.polling.controls.foreground.value).toBe(2000);
    expect(service.form.controls.pathMappings.length).toBe(1);
    expect(service.form.controls.pathMappings.at(0).getRawValue()).toEqual({
      remote: '/downloads',
      local: 'C:\\dl',
    });
  });

  it('adds one empty mapping row when the server has no mappings', async () => {
    serverSettingsMock.reload.mockResolvedValue({ ...settings(2000), pathMappings: [] });

    await service.load();

    expect(service.form.controls.pathMappings.length).toBe(1);
    expect(service.form.controls.pathMappings.at(0).getRawValue()).toEqual({
      remote: null,
      local: '',
    });
  });

  it('exposes the default remote path of the server', () => {
    expect(service.defaultRemotePath()).toBe('/data');
  });

  describe('instant save', () => {
    const mappings = () => serverSettingsMock.save.mock.calls.at(-1)![0].pathMappings;
    const row = () => service.form.controls.pathMappings.at(0);

    it('saves a changed polling interval', async () => {
      service.form.controls.polling.controls.foreground.setValue(3000);
      await flush();

      expect(serverSettingsMock.save).toHaveBeenCalledOnce();
      expect(serverSettingsMock.save.mock.calls[0][0].polling.foreground).toBe(3000);
    });

    it('adding, editing and removing a mapping each save', async () => {
      const array = service.form.controls.pathMappings;
      array.push(
        new FormGroup({
          remote: new FormControl<string | null>('/extra'),
          local: new FormControl('E:/extra', { nonNullable: true }),
        }),
      );
      await flush();
      expect(mappings()).toHaveLength(2);

      row().controls.local.setValue('D:/x');
      await flush();
      expect(mappings()[0]).toEqual({ remote: '/downloads', local: 'D:/x' });

      array.removeAt(1);
      await flush();
      expect(mappings()).toEqual([{ remote: '/downloads', local: 'D:/x' }]);
    });

    it('fills an empty remote path with the default remote path', async () => {
      row().patchValue({ remote: null, local: 'D:/x' });
      await flush();

      expect(mappings()).toEqual([{ remote: '/data', local: 'D:/x' }]);
    });

    it('does not save a row without a local path', async () => {
      service.form.controls.pathMappings.push(
        new FormGroup({
          remote: new FormControl<string | null>('/extra'),
          local: new FormControl('', { nonNullable: true }),
        }),
      );
      await flush();

      expect(serverSettingsMock.save).not.toHaveBeenCalled();
    });

    it('commits typed paths on blur', () => {
      expect(row().controls.local.updateOn).toBe('blur');
      expect(row().controls.remote.updateOn).toBe('blur');
    });

    it('a failed save reverts and shows the error toast', async () => {
      serverSettingsMock.save.mockRejectedValueOnce(new Error('disk full'));

      service.form.controls.polling.controls.foreground.setValue(3000);
      await flush();

      expect(service.form.controls.polling.controls.foreground.value).toBe(2000);
      expect(toastMock.danger).toHaveBeenCalledWith(
        'disk full',
        'general.toast.save-setting-failed-title',
      );
    });

    it('reloading for another server saves nothing', async () => {
      serverSettingsMock.reload.mockResolvedValue(settings(4000));

      currentServerId.set('s2');
      await flush();

      expect(service.form.controls.polling.controls.foreground.value).toBe(4000);
      expect(serverSettingsMock.save).not.toHaveBeenCalled();
    });
  });

  it('ignores the result of an outdated load when a newer one started', async () => {
    let resolveOld!: (value: unknown) => void;
    serverSettingsMock.reload
      .mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)))
      .mockResolvedValueOnce(settings(9000));

    const first = service.load();
    const second = service.load();
    await second;
    resolveOld(settings(1000));
    await first;

    expect(service.form.controls.polling.controls.foreground.value).toBe(9000);
  });

  describe('restore defaults', () => {
    const restore = (paneId: string) =>
      (
        stateMock.registerPaneActions.mock.calls.find(([id]) => id === paneId)![1] as {
          restoreDefaults: () => void;
        }
      ).restoreDefaults();

    it('restores and saves the default polling intervals, leaving the path mappings', async () => {
      service.form.controls.polling.patchValue({ foreground: 9000, background: 12000 });
      await flush();

      restore('polling');
      await flush();

      expect(serverSettingsMock.save.mock.calls.at(-1)![0].polling).toEqual({
        foreground: 2000,
        background: 5000,
      });
      expect(service.form.controls.pathMappings.at(0).controls.local.value).toBe('C:\\dl');
    });

    it('restores the default path mappings as one empty row and saves none', async () => {
      restore('path-mappings');
      await flush();

      expect(service.form.controls.pathMappings.length).toBe(1);
      expect(serverSettingsMock.save.mock.calls.at(-1)![0].pathMappings).toEqual([]);
    });
  });
});
