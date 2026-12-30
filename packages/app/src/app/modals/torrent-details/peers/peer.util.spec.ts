import { QbTorrentPeer } from '../../../models/torrent.model';
import { activePeerFlags, peerAddress, peerKey } from './peer.util';

const peer = (patch: Partial<QbTorrentPeer>): QbTorrentPeer => patch as QbTorrentPeer;

describe('peer.util', () => {
  it('writes an IPv6 address in brackets', () => {
    expect(peerAddress(peer({ ip: '10.0.0.1', port: 6881 }))).toBe('10.0.0.1:6881');
    expect(peerAddress(peer({ ip: '2001:db8::1', port: 6881 }))).toBe('[2001:db8::1]:6881');
  });

  it('tells two peers on one address apart by their port', () => {
    expect(peerKey(peer({ ip: '10.0.0.1', port: 1 }))).not.toBe(
      peerKey(peer({ ip: '10.0.0.1', port: 2 })),
    );
  });

  it('returns only the known flags', () => {
    expect(activePeerFlags(peer({ flags: 'U ? D' })).map(({ flag }) => flag)).toEqual(['D', 'U']);
    expect(activePeerFlags(peer({}))).toEqual([]);
    expect(activePeerFlags(undefined)).toEqual([]);
  });
});
