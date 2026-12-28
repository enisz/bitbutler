import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { CommandBusService } from './command-bus.service';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';
import { UpdateCheckService } from './update-check.service';
import { UpdateCommandHandlerService } from './update-command-handler.service';

const flushPromises = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('UpdateCommandHandlerService', () => {
  let commands$: Subject<any>;
  let autoUpdate: boolean;
  let check: ReturnType<typeof vi.fn>;
  let toastSuccess: ReturnType<typeof vi.fn>;
  let toastDanger: ReturnType<typeof vi.fn>;
  let toastShowText: ReturnType<typeof vi.fn>;
  let emit: ReturnType<typeof vi.fn>;
  const latestSkipped = signal(false);

  const found = { updateAvailable: true, releases: [{ tag_name: 'v2.1.0' }] };

  const run = async (trigger: 'automatic' | 'manual') => {
    commands$.next({ type: 'UPDATE_CHECK_FOR_UPDATE', trigger });
    await flushPromises();
  };

  beforeEach(() => {
    commands$ = new Subject();
    autoUpdate = true;
    latestSkipped.set(false);
    check = vi.fn().mockResolvedValue({ updateAvailable: false });
    toastSuccess = vi.fn();
    toastDanger = vi.fn();
    toastShowText = vi.fn();
    emit = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        UpdateCommandHandlerService,
        { provide: PlatformService, useValue: { can: () => autoUpdate } },
        { provide: CommandBusService, useValue: { commands$: commands$.asObservable(), emit } },
        { provide: UpdateCheckService, useValue: { check, latestSkipped } },
        {
          provide: ToastService,
          useValue: { success: toastSuccess, danger: toastDanger, showText: toastShowText },
        },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });

    TestBed.inject(UpdateCommandHandlerService).start();
  });

  it('shows a Details toast when the startup check finds a new version', async () => {
    check.mockResolvedValue(found);

    await run('automatic');

    expect(toastShowText).toHaveBeenCalledWith('v2.1.0', {
      title: 'services.update-command-handler.info.update-available-title',
      type: 'info',
      category: 'updates',
      actions: [
        {
          label: 'services.update-command-handler.button.details',
          kind: 'primary',
          onClick: expect.any(Function),
        },
      ],
    });
    expect(emit).not.toHaveBeenCalled();

    toastShowText.mock.calls[0][1].actions[0].onClick();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS', pane: 'updates' });
  });

  it('stays silent at startup when up to date', async () => {
    await run('automatic');

    expect(check).toHaveBeenCalled();
    expect(toastShowText).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('stays silent at startup when the latest version is skipped', async () => {
    check.mockResolvedValue(found);
    latestSkipped.set(true);

    await run('automatic');

    expect(toastShowText).not.toHaveBeenCalled();
  });

  it('shows the failure toast when the startup check fails', async () => {
    check.mockResolvedValue({ updateAvailable: false, error: 'Network unreachable' });

    await run('automatic');

    expect(toastDanger).toHaveBeenCalledWith(
      'Network unreachable',
      'services.update-command-handler.error.check-failed-title',
    );
  });

  it('does nothing when a check is already running', async () => {
    check.mockResolvedValue(null);

    await run('automatic');

    expect(toastShowText).not.toHaveBeenCalled();
    expect(toastDanger).not.toHaveBeenCalled();
  });

  it.each([found, { updateAvailable: false }, { updateAvailable: false, error: 'offline' }])(
    'opens the Updates pane and checks for the menu item, without toasts',
    async (response) => {
      check.mockResolvedValue(response);

      await run('manual');

      expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS', pane: 'updates' });
      expect(check).toHaveBeenCalled();
      expect(toastShowText).not.toHaveBeenCalled();
      expect(toastDanger).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
    },
  );

  it('opens the pane for the menu item while the startup check still runs', async () => {
    check.mockReturnValueOnce(new Promise(() => {}));
    await run('automatic');

    await run('manual');

    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS', pane: 'updates' });
  });

  it('does nothing on a platform without updates', async () => {
    autoUpdate = false;

    await run('manual');

    expect(check).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});
