import { describe, expect, it } from 'vitest';
import { changesConnection, normalizeNewServer, normalizeServerChanges } from './servers.js';

const valid = { name: 'One', host: 'one.example', port: 8080 };

describe('normalizeNewServer', () => {
  it('turns useHttps into the https protocol and autoLogin into auto_login', () => {
    expect(
      normalizeNewServer({ ...valid, useHttps: true, autoLogin: true, password: 'p' }),
    ).toEqual({
      id: undefined,
      name: 'One',
      host: 'one.example',
      protocol: 'https',
      port: 8080,
      username: '',
      password: 'p',
      auto_login: true,
    });
  });

  it.each([
    [{ ...valid, name: undefined }, "Field 'name' is required."],
    [{ ...valid, host: 'http://one.example' }, "Field 'host' must be a host only"],
    [{ ...valid, port: 0 }, "Field 'port' must be an integer"],
    [{ ...valid, port: 65536 }, "Field 'port' must be an integer"],
    [null, 'Invalid server payload.'],
  ])('rejects %j', (input, message) => {
    expect(() => normalizeNewServer(input)).toThrow(message);
  });
});

describe('normalizeServerChanges', () => {
  it('has no password key when the changes have none', () => {
    expect(normalizeServerChanges({ name: 'x' })).toEqual({ name: 'x' });
  });

  it.each([
    ['', null],
    ['secret', 'secret'],
  ])('keeps the password %j as %j', (password, expected) => {
    expect(normalizeServerChanges({ password })).toEqual({ password: expected });
  });
});

describe('changesConnection', () => {
  it.each([
    [{ name: 'x' }, false],
    [{ host: 'h' }, true],
    [{ port: 1 }, true],
    [{ protocol: 'http' }, true],
    [{ useHttps: true }, true],
  ])('%j -> %s', (changes, expected) => {
    expect(changesConnection(changes)).toBe(expected);
  });
});
