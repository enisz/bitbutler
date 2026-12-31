import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addPeers, banPeers } from './peers.js';

const mockQbCall = vi.fn();

vi.mock('./client.js', () => ({
  qbCall: (...args: unknown[]) => mockQbCall(...args),
}));

describe('peers', () => {
  beforeEach(() => {
    mockQbCall.mockReset();
    mockQbCall.mockResolvedValue({ h: { added: 1, failed: 1 } });
  });

  it('adds peers and tells how many were accepted', async () => {
    expect(await addPeers('s', ' h ', [' 1.2.3.4:6881', '', '[2001:db8::1]:6881'])).toEqual({
      added: 1,
      failed: 1,
    });
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: '/api/v2/torrents/addPeers',
      form: { hashes: 'h', peers: '1.2.3.4:6881|[2001:db8::1]:6881' },
    });
  });

  it('fails when the server does not know the torrent', async () => {
    mockQbCall.mockResolvedValue({});
    await expect(addPeers('s', 'h', ['1.2.3.4:1'])).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('bans addresses with a port, without which the server skips them', async () => {
    await banPeers('s', ['1.2.3.4', '2001:db8::1']);
    expect(mockQbCall).toHaveBeenCalledWith('s', {
      method: 'POST',
      path: '/api/v2/transfer/banPeers',
      form: { peers: '1.2.3.4:1|[2001:db8::1]:1' },
    });
  });

  it.each([
    ['no hash', () => addPeers('s', ' ', ['1.2.3.4:1'])],
    ['no peer', () => addPeers('s', 'h', [' '])],
    ['a peer without a port', () => addPeers('s', 'h', ['1.2.3.4'])],
    ['two peers in one', () => addPeers('s', 'h', ['1.2.3.4:1|1.2.3.5:1'])],
    ['no address to ban', () => banPeers('s', [''])],
    ['an address to ban with a port', () => banPeers('s', ['1.2.3.4:1'])],
    ['a name to ban', () => banPeers('s', ['a.example'])],
  ])('refuses %s', async (_name, call) => {
    await expect(call()).rejects.toMatchObject({ code: 'INVALID' });
    expect(mockQbCall).not.toHaveBeenCalled();
  });
});
