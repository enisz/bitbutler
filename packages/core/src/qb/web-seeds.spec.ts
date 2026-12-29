import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type CorePlatform, setCorePlatform } from '../platform.js';
import { createFakePlatform } from '../testing/fake-platform.js';
import { addWebSeeds, editWebSeed, removeWebSeeds, webseeds } from './web-seeds.js';

const mockQbCall = vi.fn();

vi.mock('./client.js', () => ({
  qbCall: (...args: unknown[]) => mockQbCall(...args),
}));

describe('web seeds', () => {
  let platform: CorePlatform;

  const serverVersion = (webapiVersion: string | null) =>
    vi
      .mocked(platform.servers.getConnectionInfo)
      .mockReturnValue({ exportAvailable: null, webapiVersion, qbVersion: null });

  beforeEach(() => {
    platform = createFakePlatform();
    setCorePlatform(platform);
    mockQbCall.mockReset();
    mockQbCall.mockResolvedValue('');
  });

  it.each([
    ['2.9.3', false],
    ['2.11.2', false],
    ['2.11.4', true],
    ['2.15.1', true],
    ['3.0', true],
    [null, false],
  ])('WebAPI %s: editable is %s', async (version, editable) => {
    serverVersion(version);
    const seeds = [{ url: 'http://example.com/' }];
    mockQbCall.mockResolvedValue(seeds);

    expect(await webseeds('s', ' h ')).toEqual({ seeds, editable });
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'GET',
      path: '/api/v2/torrents/webseeds',
      query: { hash: 'h' },
    });
  });

  it('encodes each address before joining them, as the server decodes them once', async () => {
    await addWebSeeds('s', 'h', ['http://a.example/x%2Fy', 'http://b.example/']);
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: '/api/v2/torrents/addWebSeeds',
      form: { hash: 'h', urls: 'http%3A%2F%2Fa.example%2Fx%252Fy|http%3A%2F%2Fb.example%2F' },
    });
  });

  it('adds an address once', async () => {
    await addWebSeeds('s', 'h', ['http://a.example/x y', ' http://a.example/x%20y ']);
    expect(mockQbCall.mock.calls[0][1].form.urls).toBe('http%3A%2F%2Fa.example%2Fx%2520y');
  });

  it('edits an address', async () => {
    await editWebSeed('s', 'h', 'http://a.example/x y', 'http://b.example/');
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: '/api/v2/torrents/editWebSeed',
      form: {
        hash: 'h',
        origUrl: 'http%3A%2F%2Fa.example%2Fx%2520y',
        newUrl: 'http%3A%2F%2Fb.example%2F',
      },
    });
  });

  it('removes addresses', async () => {
    await removeWebSeeds('s', 'h', ['http://a.example']);
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: '/api/v2/torrents/removeWebSeeds',
      form: { hash: 'h', urls: 'http%3A%2F%2Fa.example' },
    });
  });

  it.each([
    ['no hash', () => addWebSeeds('s', ' ', ['http://a.example/'])],
    ['no address', () => addWebSeeds('s', 'h', [])],
    ['a wrong address', () => addWebSeeds('s', 'h', ['http://a.example/', 'nonsense'])],
    ['a wrong new address', () => editWebSeed('s', 'h', 'http://a.example/', 'nonsense')],
    ['no address to remove', () => removeWebSeeds('s', 'h', [])],
  ])('refuses %s without a request', async (_name, call) => {
    await expect(call()).rejects.toMatchObject({ code: 'INVALID' });
    expect(mockQbCall).not.toHaveBeenCalled();
  });
});
