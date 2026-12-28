import { isLocalHost } from './local-host';

describe('isLocalHost', () => {
  it.each([
    'nas',
    'nas.local',
    'NAS.LAN',
    'nas.home.arpa',
    '192.168.1.5',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.9.9',
    '[fe80::1]',
    'fd12::5',
  ])('%s is on the local network', (host) => expect(isLocalHost(host)).toBe(true));

  it.each([
    '',
    'localhost',
    '127.0.0.1',
    'example.org',
    'nas.example.org',
    '8.8.8.8',
    '172.32.0.1',
    '2001:db8::1',
  ])('%s may be anywhere', (host) => expect(isLocalHost(host)).toBe(false));
});
