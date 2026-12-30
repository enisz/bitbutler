import { TestBed } from '@angular/core/testing';
import { PeerLogGridSettingsService } from './peer-log-grid.settings.service';
import { SettingsService } from './settings.service';

describe('PeerLogGridSettingsService', () => {
  const settings = { get: vi.fn(), set: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    settings.get.mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [{ provide: SettingsService, useValue: settings }],
    });
  });

  it('starts without a column state and stores one under its own id', async () => {
    const service = TestBed.inject(PeerLogGridSettingsService);
    expect(await service.load()).toEqual({ columnState: [] });

    await service.save({ columnState: [{ colId: 'reason', hide: false }] });
    expect(settings.set).toHaveBeenCalledWith('PeerLogGridSettingsService', {
      columnState: [{ colId: 'reason', hide: false }],
    });
  });
});
