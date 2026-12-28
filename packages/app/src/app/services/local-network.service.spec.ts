import { TestBed } from '@angular/core/testing';
import type { LocalNetworkState } from '@bitbutler/shared';
import { TranslateService } from '@ngx-translate/core';
import { QbError } from '../models/qb-error.model';
import { ConfirmService } from './confirm.service';
import { LocalNetworkService } from './local-network.service';
import { ToastService } from './toast.service';

describe('LocalNetworkService', () => {
  const confirm = vi.fn();
  const showText = vi.fn();
  let service: LocalNetworkService;
  let request: ReturnType<typeof vi.spyOn>;

  const stateIs = (state: LocalNetworkState) =>
    vi.spyOn(window.bitbutler.localNetwork, 'getState').mockResolvedValue(state);

  beforeEach(() => {
    confirm.mockReset().mockResolvedValue(true);
    showText.mockReset();
    request = vi.spyOn(window.bitbutler.localNetwork, 'request').mockResolvedValue('granted');
    TestBed.configureTestingModule({
      providers: [
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { showText } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
    service = TestBed.inject(LocalNetworkService);
  });

  it('explains first, then lets Android ask', async () => {
    stateIs('prompt');
    await service.prepare('nas');
    expect(confirm.mock.calls[0][0]).toBe('services.local-network.explain-title');
    expect(confirm.mock.invocationCallOrder[0]).toBeLessThan(request.mock.invocationCallOrder[0]);
  });

  it('does not let Android ask after "Not now"', async () => {
    stateIs('prompt');
    confirm.mockResolvedValue(false);
    await service.prepare('nas');
    expect(request).not.toHaveBeenCalled();
  });

  it.each(['granted', 'denied'] as const)('says nothing when it is already %s', async (state) => {
    stateIs(state);
    await service.prepare('nas');
    expect(confirm).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it('says nothing about a server on the internet', async () => {
    stateIs('prompt');
    await service.prepare('example.org');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('offers the settings when the server does not answer without the permission', async () => {
    stateIs('denied');
    const openSettings = vi.spyOn(window.bitbutler.localNetwork, 'openSettings');
    expect(await service.reportBlocked(new QbError('UNREACHABLE', 'timeout'), 'Failed')).toBe(true);
    const [message, options] = showText.mock.calls[0];
    expect(message).toBe('services.local-network.blocked-message');
    expect(options).toMatchObject({ type: 'danger', title: 'Failed' });
    options.actions[0].onClick();
    expect(openSettings).toHaveBeenCalledOnce();
  });

  it('leaves every other failure to the caller', async () => {
    stateIs('denied');
    expect(await service.reportBlocked(new QbError('UNAUTHENTICATED', 'no'), 'x')).toBe(false);
    expect(await service.reportBlocked(new Error('no'), 'x')).toBe(false);
    stateIs('granted');
    expect(await service.reportBlocked(new QbError('UNREACHABLE', 'no'), 'x')).toBe(false);
    expect(showText).not.toHaveBeenCalled();
  });
});
