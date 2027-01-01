import { isPeerAddress } from './peer-address';

describe('isPeerAddress', () => {
  it.each(['1.2.3.4:6881', '255.0.0.1:65535', '[2001:db8::1]:6881', '[::1]:1'])(
    'accepts %s',
    (text) => expect(isPeerAddress(text)).toBe(true),
  );

  it.each([
    '1.2.3.4',
    '1.2.3.4:0',
    '1.2.3.4:65536',
    '1.2.3:6881',
    '256.1.1.1:6881',
    '01.2.3.4:6881',
    '2001:db8::1:6881',
    '[2001:db8::1]',
    '[1.2.3.4]:6881',
    '[zz::1]:6881',
    'a.example:6881',
    '1.2.3.4:6881 1.2.3.5:6881',
  ])('refuses %s', (text) => expect(isPeerAddress(text)).toBe(false));
});
