import type { IpcResult } from '@bitbutler/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askForLocalNetwork } from './local-network.js';

describe('askForLocalNetwork', () => {
  const UNREACHABLE: IpcResult<unknown> = { ok: false, code: 'UNREACHABLE', message: 'timeout' };
  const request = vi.fn(async () => ({ granted: true }));
  const login = vi.fn(async (): Promise<IpcResult<unknown>> => ({ ok: true, data: 1 }));
  const ask = () => askForLocalNetwork({ request }, login)('srv');

  beforeEach(() => {
    request.mockReset().mockResolvedValue({ granted: true });
    login.mockReset().mockResolvedValue({ ok: true, data: 1 });
  });

  it('asks before it signs in', async () => {
    expect(await ask()).toEqual({ ok: true, data: 1 });
    expect(login).toHaveBeenCalledWith('srv');
    expect(request.mock.invocationCallOrder[0]).toBeLessThan(login.mock.invocationCallOrder[0]);
  });

  it('still signs in without the permission: the server may be on the internet', async () => {
    request.mockResolvedValue({ granted: false });
    expect(await ask()).toEqual({ ok: true, data: 1 });
  });

  // FAILED, because the interface tries again by itself after UNREACHABLE and would ask each time.
  it('says that the missing permission may be why the server does not answer', async () => {
    request.mockResolvedValue({ granted: false });
    login.mockResolvedValue(UNREACHABLE);
    const result = await ask();
    expect(result).toMatchObject({ ok: false, code: 'FAILED' });
    expect((result as { message: string }).message).toContain('local network');
  });

  it('leaves every other failure as it is', async () => {
    login.mockResolvedValue(UNREACHABLE);
    expect(await ask()).toBe(UNREACHABLE);
    request.mockResolvedValue({ granted: false });
    const wrong: IpcResult<unknown> = { ok: false, code: 'UNAUTHENTICATED', message: 'no' };
    login.mockResolvedValue(wrong);
    expect(await ask()).toBe(wrong);
  });

  it('signs in when asking fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    request.mockRejectedValue(new Error('no plugin'));
    expect(await ask()).toEqual({ ok: true, data: 1 });
  });
});
