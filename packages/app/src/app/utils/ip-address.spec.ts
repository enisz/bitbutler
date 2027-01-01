import { normalizeIp } from './ip-address';

describe('normalizeIp', () => {
  it.each([
    ['185.107.57.12', '185.107.57.12'],
    ['  10.0.0.1 ', '10.0.0.1'],
    ['2001:DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['::1', '::1'],
  ])('%s -> %s', (text, expected) => {
    expect(normalizeIp(text)).toBe(expected);
  });

  it.each([
    '',
    '256.1.1.1',
    '1.2.3',
    '1.2.3.4.5',
    '01.2.3.4',
    '1.2.3.4/24',
    'host',
    ':',
    '1::2::3',
  ])('"%s" is no address', (text) => {
    expect(normalizeIp(text)).toBeNull();
  });
});
