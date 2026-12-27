import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ElectronService } from './electron.service';
import { UpdateCheckService } from './update-check.service';
import { UpdateSettingsService } from './update-settings.service';
import { UpdaterService, UpdaterStatus } from './updater.service';

describe('UpdateCheckService', () => {
  let service: UpdateCheckService;
  let checkForUpdate: ReturnType<typeof vi.fn>;
  let load: ReturnType<typeof vi.fn>;
  let save: ReturnType<typeof vi.fn>;
  let reset: ReturnType<typeof vi.fn>;
  const updaterStatus = signal<UpdaterStatus>('idle');

  const found = { updateAvailable: true, releases: [{ tag_name: 'v2.1.0' }] };

  const setup = () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronService, useValue: { checkForUpdate } },
        { provide: UpdateSettingsService, useValue: { load, save } },
        { provide: UpdaterService, useValue: { status: updaterStatus, reset } },
      ],
    });
    service = TestBed.inject(UpdateCheckService);
  };

  /** As after a restart: a fresh service that reads what the last one stored. */
  const restart = () => {
    TestBed.resetTestingModule();
    setup();
  };

  beforeEach(() => {
    localStorage.clear();
    updaterStatus.set('idle');
    checkForUpdate = vi.fn().mockResolvedValue(found);
    load = vi.fn().mockResolvedValue({ skippedVersion: null });
    save = vi.fn().mockResolvedValue(undefined);
    reset = vi.fn();
    setup();
  });

  it('stores the result and the time of a successful check', async () => {
    await service.check();

    expect(service.result()?.releases?.[0].tag_name).toBe('v2.1.0');
    expect(service.error()).toBeNull();
    expect(service.lastCheckedAt()).toEqual(expect.any(Number));
    expect(service.checking()).toBe(false);
  });

  it('keeps the time in Unix seconds', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_500);

    await service.check();

    expect(service.lastCheckedAt()).toBe(1_700_000_000);
    vi.restoreAllMocks();
  });

  it('stores the error and clears checking when the check fails', async () => {
    checkForUpdate.mockResolvedValue({ updateAvailable: false, error: 'rate limit' });

    await service.check();

    expect(service.error()).toBe('rate limit');
    expect(service.result()).toBeNull();
    expect(service.checking()).toBe(false);
    expect(service.lastCheckedAt()).toBeNull();
  });

  it('remembers the time of the last successful check after a restart', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_500);
    await service.check();
    vi.restoreAllMocks();

    restart();

    expect(service.lastCheckedAt()).toBe(1_700_000_000);
  });

  it('keeps the stored time when a check fails or the main process rejects', async () => {
    localStorage.setItem('bb.updates.lastCheckedAt', '1600000000');
    restart();

    checkForUpdate.mockResolvedValueOnce({ updateAvailable: false, error: 'rate limit' });
    await service.check();
    checkForUpdate.mockRejectedValueOnce(new Error('offline'));
    await service.check();
    restart();

    expect(service.lastCheckedAt()).toBe(1_600_000_000);
  });

  it('ignores a stored time that is not a number', () => {
    localStorage.setItem('bb.updates.lastCheckedAt', 'garbage');
    restart();

    expect(service.lastCheckedAt()).toBeNull();
  });

  it('clears checking when the main process rejects', async () => {
    checkForUpdate.mockRejectedValue(new Error('offline'));

    await service.check();

    expect(service.checking()).toBe(false);
    expect(service.error()).toBe('offline');
  });

  it('clears the previous error when a check starts again', async () => {
    checkForUpdate.mockResolvedValueOnce({ updateAvailable: false, error: 'rate limit' });
    await service.check();

    await service.check();

    expect(service.error()).toBeNull();
  });

  it('ignores a second check while one runs', async () => {
    const first = service.check();
    const second = await service.check();

    expect(second).toBeNull();
    await first;
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it('remembers the skipped version', async () => {
    await service.check();
    expect(service.latestSkipped()).toBe(false);

    await service.skipLatest();

    expect(save).toHaveBeenCalledWith({ skippedVersion: '2.1.0' });
    expect(service.latestSkipped()).toBe(true);
  });

  it('knows a stored skipped version after a check', async () => {
    load.mockResolvedValue({ skippedVersion: '2.1.0' });

    await service.check();

    expect(service.latestSkipped()).toBe(true);
  });

  it('keeps the result when the skipped version cannot be read', async () => {
    load.mockRejectedValue(new Error('db'));

    await service.check();

    expect(service.result()).toEqual(found);
    expect(service.error()).toBeNull();
  });

  it('clears a failed download, so the new result can show', async () => {
    updaterStatus.set('error');

    await service.check();

    expect(reset).toHaveBeenCalled();
  });

  it('leaves a running download alone', async () => {
    updaterStatus.set('downloading');

    await service.check();

    expect(reset).not.toHaveBeenCalled();
  });
});
