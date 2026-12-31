import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmService } from './confirm.service';
import { PeerBanService } from './peer-ban.service';
import { QbService } from './qb.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

describe('PeerBanService', () => {
  const confirm = vi.fn();
  const banPeers = vi.fn();
  const danger = vi.fn();
  let service: PeerBanService;

  beforeEach(() => {
    vi.resetAllMocks();
    confirm.mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfirmService, useValue: { confirm } },
        { provide: QbService, useValue: { transfer: { banPeers } } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
        { provide: ToastService, useValue: { danger } },
      ],
    });
    service = TestBed.inject(PeerBanService);
  });

  it('bans the address once that is confirmed', async () => {
    expect(await service.ban('1.2.3.4')).toBe(true);
    expect(confirm.mock.calls[0][1].data).toEqual({ ip: '1.2.3.4' });
    expect(banPeers).toHaveBeenCalledWith('srv', ['1.2.3.4'], { suppressErrors: true });
  });

  it('does nothing when it is not confirmed', async () => {
    confirm.mockResolvedValue(false);
    expect(await service.ban('1.2.3.4')).toBe(false);
    expect(banPeers).not.toHaveBeenCalled();
  });

  it('says why it failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    banPeers.mockRejectedValue(new Error('<no>'));
    expect(await service.ban('1.2.3.4')).toBe(false);
    expect(danger).toHaveBeenCalledWith('&lt;no&gt;', 'services.peer-ban.failed-title');
  });
});
