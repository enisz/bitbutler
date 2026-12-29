import { describe, expect, it } from 'vitest';
import { webSeedUrl } from './web-seed-url.js';

describe('webSeedUrl', () => {
  it.each([
    ['a plain address', 'http://example.com/files/', 'http://example.com/files/'],
    ['spaces around it', '  ftp://example.com/a ', 'ftp://example.com/a'],
    ['no path', 'http://example.com', 'http://example.com'],
    ['an explicit default port', 'http://example.com:80/a', 'http://example.com:80/a'],
    ['a path with dots', 'http://example.com/a/../b', 'http://example.com/a/../b'],
    ['an IPv6 host', 'http://[::1]:8080/f', 'http://[::1]:8080/f'],
    ['an accented host', 'https://ő.example/árvíz/', 'https://xn--8fa.example/%C3%A1rv%C3%ADz/'],
    ['an accented host with a port', 'https://ő.example:81/', 'https://xn--8fa.example:81/'],
    ['a space', 'http://example.com/a b/', 'http://example.com/a%20b/'],
    ['a separator', 'http://example.com/a|b', 'http://example.com/a%7Cb'],
    ['a user name', 'ftp://me:p%40ss@example.com/a', 'ftp://me:p%40ss@example.com/a'],
    [
      'what is encoded already',
      'https://example.com/a%20b/x%2Fy/?k=100%25',
      'https://example.com/a%20b/x%2Fy/?k=100%25',
    ],
    [
      'the form that qBittorrent lists',
      'https://example.com/a b/x%2Fy/?k=100%25',
      'https://example.com/a%20b/x%2Fy/?k=100%25',
    ],
    ['a lone percent sign', 'http://example.com/100%', 'http://example.com/100%25'],
  ])('handles %s', (_name, input, expected) => {
    expect(webSeedUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'example.com/a',
    'magnet:?xt=urn:btih:abc',
    'http://',
    'http:/example.com/a',
  ])('refuses %j', (input) => {
    expect(webSeedUrl(input)).toBeNull();
  });
});
