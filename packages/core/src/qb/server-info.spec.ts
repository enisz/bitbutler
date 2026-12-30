import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type ConnectionInfo, type CorePlatform, setCorePlatform } from '../platform.js';
import { createFakePlatform } from '../testing/fake-platform.js';
import { getWebapiVersion, refreshServerInfo, resolveFullMode } from './server-info.js';

const mockQbCall = vi.hoisted(() => vi.fn());
const mockQbRequest = vi.hoisted(() => vi.fn());

vi.mock('./client.js', () => ({ qbCall: mockQbCall }));
vi.mock('./session.js', () => ({ qbRequest: mockQbRequest }));

let platform: CorePlatform;

beforeEach(() => {
  vi.resetAllMocks();
  platform = createFakePlatform();
  setCorePlatform(platform);
});

const storedInfo = (extra: Partial<ConnectionInfo>): void => {
  vi.mocked(platform.servers.getConnectionInfo).mockReturnValue({
    exportAvailable: null,
    webapiVersion: null,
    qbVersion: null,
    ...extra,
  });
};

describe('getWebapiVersion', () => {
  it('returns the stored value', () => {
    storedInfo({ webapiVersion: '2.11.2' });
    expect(getWebapiVersion('s1')).toBe('2.11.2');
  });

  it('returns null when nothing is stored', () => {
    storedInfo({ webapiVersion: null });
    expect(getWebapiVersion('s1')).toBeNull();
  });
});

describe('resolveFullMode', () => {
  it('returns true without probing when cached value is 1', async () => {
    storedInfo({ exportAvailable: 1 });
    expect(await resolveFullMode('s1')).toBe(true);
    expect(mockQbRequest).not.toHaveBeenCalled();
  });

  it('probes again when the cached value is 0, for the server may have been updated', async () => {
    storedInfo({ exportAvailable: 0 });
    mockQbRequest.mockResolvedValue(new Uint8Array());
    expect(await resolveFullMode('s1')).toBe(true);
  });

  it('probes live when cached value is null', async () => {
    storedInfo({ exportAvailable: null });
    mockQbRequest.mockResolvedValue(new Uint8Array());
    expect(await resolveFullMode('s1')).toBe(true);
    expect(mockQbRequest).toHaveBeenCalled();
  });

  it('is false when the probe returns 404', async () => {
    storedInfo({ exportAvailable: null });
    mockQbRequest.mockRejectedValue(JSON.stringify({ status: 404 }));
    expect(await resolveFullMode('s1')).toBe(false);
  });

  it('is true when the probe fails with another HTTP status', async () => {
    storedInfo({ exportAvailable: null });
    mockQbRequest.mockRejectedValue(JSON.stringify({ status: 500 }));
    expect(await resolveFullMode('s1')).toBe(true);
  });

  it('is false when the probe fails with a non-HTTP error', async () => {
    storedInfo({ exportAvailable: null });
    mockQbRequest.mockRejectedValue('network down');
    expect(await resolveFullMode('s1')).toBe(false);
  });
});

describe('refreshServerInfo', () => {
  beforeEach(() => {
    mockQbCall.mockImplementation(async (_id: string, { path }: { path: string }) =>
      path.endsWith('webapiVersion') ? ' 2.11.2\n' : ' v5.0.1 ',
    );
  });

  it('trims versions, persists with exportAvailable 1 and returns the info', async () => {
    storedInfo({ exportAvailable: 1 });
    expect(await refreshServerInfo('s1')).toEqual({
      webapiVersion: '2.11.2',
      qbVersion: 'v5.0.1',
      isFullMode: true,
    });
    expect(platform.servers.setConnectionInfo).toHaveBeenCalledWith('s1', {
      exportAvailable: 1,
      webapiVersion: '2.11.2',
      qbVersion: 'v5.0.1',
    });
  });

  it('persists exportAvailable 0 when full mode is unavailable', async () => {
    storedInfo({ exportAvailable: 0 });
    mockQbRequest.mockRejectedValue(JSON.stringify({ status: 404 }));
    expect((await refreshServerInfo('s1')).isFullMode).toBe(false);
    expect(platform.servers.setConnectionInfo).toHaveBeenCalledWith(
      's1',
      expect.objectContaining({ exportAvailable: 0 }),
    );
  });

  it('persists nothing when a version request fails', async () => {
    storedInfo({ exportAvailable: 1 });
    mockQbCall.mockRejectedValue(new Error('boom'));
    await expect(refreshServerInfo('s1')).rejects.toThrow('boom');
    expect(platform.servers.setConnectionInfo).not.toHaveBeenCalled();
  });
});
