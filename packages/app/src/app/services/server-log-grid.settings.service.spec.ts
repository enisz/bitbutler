import { TestBed } from '@angular/core/testing';
import { ServerLogGridSettingsService } from './server-log-grid.settings.service';
import { SettingsService } from './settings.service';

describe('ServerLogGridSettingsService', () => {
  const settings = { get: vi.fn(), set: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    settings.get.mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [{ provide: SettingsService, useValue: settings }],
    });
  });

  it('starts without a column state and stores one under its own id', async () => {
    const service = TestBed.inject(ServerLogGridSettingsService);
    expect(await service.load()).toEqual({ columnState: [] });

    await service.save({ columnState: [{ colId: 'type_raw', hide: false }] });
    expect(settings.set).toHaveBeenCalledWith('ServerLogGridSettingsService', {
      columnState: [{ colId: 'type_raw', hide: false }],
    });
  });
});
