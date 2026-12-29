import { isWebAddress } from './web-address';

describe('isWebAddress', () => {
  it.each(['http://a.example', 'HTTPS://a.example/x y/', 'ftp://a.example/', 'http://[::1]:80/'])(
    'accepts %s',
    (text) => expect(isWebAddress(text)).toBe(true),
  );

  it.each(['', 'a.example/x', 'magnet:?xt=1', 'http://', 'http:///x', 'http://a b/'])(
    'refuses %j',
    (text) => expect(isWebAddress(text)).toBe(false),
  );
});
