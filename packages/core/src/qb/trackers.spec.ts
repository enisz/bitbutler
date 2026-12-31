import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addTrackers, editTracker, removeTrackers } from './trackers.js';

const mockQbCall = vi.fn();

vi.mock('./client.js', () => ({
  qbCall: (...args: unknown[]) => mockQbCall(...args),
}));

describe('trackers', () => {
  beforeEach(() => {
    mockQbCall.mockReset();
    mockQbCall.mockResolvedValue('');
  });

  const sent = (endpoint: string, form: Record<string, string>) =>
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: `/api/v2/torrents/${endpoint}`,
      form,
    });

  it('adds one address per line and keeps the empty lines, which are the tiers', async () => {
    await addTrackers('s', ' h ', ['', ' udp://a.example:1/announce ', ' ', 'wss://b.example']);
    sent('addTrackers', { hash: 'h', urls: '\nudp://a.example:1/announce\n\nwss://b.example' });
  });

  it('names the address to change for older and newer servers', async () => {
    await editTracker('s', 'h', 'http://a.example/x', 'https://a.example/x');
    sent('editTracker', {
      hash: 'h',
      origUrl: 'http://a.example/x',
      url: 'http://a.example/x',
      newUrl: 'https://a.example/x',
    });
  });

  it('removes an address in both forms that servers expect', async () => {
    await removeTrackers('s', 'h', ['http://a.example/x%2Fy']);
    sent('removeTrackers', {
      hash: 'h',
      urls: 'http://a.example/x%2Fy|http%3A%2F%2Fa.example%2Fx%252Fy',
    });
  });

  it.each([
    ['no hash', () => addTrackers('s', ' ', ['http://a.example/'])],
    ['no address', () => addTrackers('s', 'h', ['', ' '])],
    ['another scheme', () => addTrackers('s', 'h', ['ftp://a.example/'])],
    ['two addresses in one', () => addTrackers('s', 'h', ['http://a.example/\nhttp://b.example/'])],
    ['a wrong new address', () => editTracker('s', 'h', 'http://a.example/', 'nonsense')],
    ['no address to change', () => editTracker('s', 'h', '', 'http://a.example/')],
    ['no address to remove', () => removeTrackers('s', 'h', [])],
  ])('refuses %s without a request', async (_name, call) => {
    await expect(call()).rejects.toMatchObject({ code: 'INVALID' });
    expect(mockQbCall).not.toHaveBeenCalled();
  });
});
