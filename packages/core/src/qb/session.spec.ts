import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CorePlatform, type HttpResponse, setCorePlatform } from '../platform.js';
import { createFakePlatform } from '../testing/fake-platform.js';
import { toQbError } from './errors.js';
import { refreshServerInfo } from './server-info.js';
import { getCookieJar, loginServer, logoutServer, qbRelogin, qbRequest } from './session.js';

vi.mock('./server-info.js', () => ({ refreshServerInfo: vi.fn() }));

let platform: CorePlatform;

const response = (extra: Partial<HttpResponse> = {}): HttpResponse => ({
  status: 200,
  statusText: 'OK',
  contentType: 'text/plain',
  setCookies: [],
  body: 'Ok.',
  ...extra,
});

const answer = (extra: Partial<HttpResponse> = {}): void => {
  vi.mocked(platform.sendHttp).mockResolvedValue(response(extra));
};

beforeEach(() => {
  platform = createFakePlatform();
  setCorePlatform(platform);
  getCookieJar().clear();
  getCookieJar().set('s1', 'SID=old');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('qbRequest', () => {
  it('sends the session headers, the timeout and the query', async () => {
    answer();

    await qbRequest({ id: 's1', path: '/api/v2/test', query: { rid: 5 } });

    expect(platform.sendHttp).toHaveBeenCalledWith({
      url: 'http://localhost:8080/api/v2/test?rid=5',
      method: 'GET',
      headers: {
        Cookie: 'SID=old',
        Referer: 'http://localhost:8080',
        Origin: 'http://localhost:8080',
      },
      body: undefined,
      responseType: 'text',
      timeoutMs: 20000,
    });
  });

  it('passes a form and multipart parts on as the body', async () => {
    answer();
    const parts = [{ name: 'urls', value: 'magnet:a' }];

    await qbRequest({ id: 's1', path: '/p', method: 'post', form: { hashes: 'abc' } });
    await qbRequest({ id: 's1', path: '/p', method: 'POST', multipart: parts });

    expect(vi.mocked(platform.sendHttp).mock.calls.map(([r]) => r.body)).toEqual([
      { kind: 'form', fields: { hashes: 'abc' } },
      { kind: 'multipart', parts },
    ]);
  });

  it('asks for bytes and returns them', async () => {
    const bytes = Uint8Array.from([1, 2]);
    answer({ body: bytes });

    await expect(qbRequest({ id: 's1', path: '/p', responseType: 'bytes' })).resolves.toBe(bytes);
    expect(vi.mocked(platform.sendHttp).mock.calls[0][0].responseType).toBe('bytes');
  });

  it.each([
    [['QBT_SID_8080=new; HttpOnly'], 'QBT_SID_8080=new'],
    [['a=1; Path=/, SID=new2; HttpOnly'], 'SID=new2'],
  ])('replaces the cookie with a rotated one (%s)', async (setCookies, expected) => {
    answer({ setCookies });

    await qbRequest({ id: 's1', path: '/p' });

    expect(getCookieJar().get('s1')).toBe(expected);
  });

  it('leaves the jar alone on a failed response and throws the HTTP error', async () => {
    answer({
      status: 500,
      statusText: 'Server Error',
      body: 'boom',
      setCookies: ['SID=new; HttpOnly'],
    });

    const err = await qbRequest({ id: 's1', path: '/p' }).catch((e: unknown) => e);

    expect(JSON.parse(err as string)).toEqual({
      name: 'QbHttpError',
      status: 500,
      statusText: 'Server Error',
      body: 'boom',
      path: '/p',
    });
    expect(getCookieJar().get('s1')).toBe('SID=old');
  });

  it.each([
    ['application/json; charset=utf-8', '{"a":1}', { a: 1 }],
    ['application/json', 'not json', 'not json'],
    ['text/plain', '{"a":1}', '{"a":1}'],
  ])('reads a %s response', async (contentType, body, expected) => {
    answer({ contentType, body });

    await expect(qbRequest({ id: 's1', path: '/p' })).resolves.toEqual(expected);
  });

  it.each([
    new TypeError('fetch failed'),
    Object.assign(new Error('timed out'), { name: 'TimeoutError' }),
  ])('lets "$message" through, which maps to UNREACHABLE', async (failure) => {
    vi.mocked(platform.sendHttp).mockRejectedValue(failure);

    const err = await qbRequest({ id: 's1', path: '/p' }).catch((e: unknown) => e);

    expect(err).toBe(failure);
    expect(toQbError(err).code).toBe('UNREACHABLE');
  });
});

describe('login and logout', () => {
  const loggedIn = () => answer({ setCookies: ['SID=fresh; HttpOnly'] });

  it('reports the login after the cookie is stored', async () => {
    loggedIn();
    let cookieAtReport: string | undefined;
    vi.mocked(platform.events.session).mockImplementation(() => {
      cookieAtReport = getCookieJar().get('s1');
    });

    await loginServer('s1');

    expect(platform.events.session).toHaveBeenCalledWith('s1', 'logged-in');
    expect(cookieAtReport).toBe('SID=fresh');
    expect(vi.mocked(platform.sendHttp).mock.calls[0][0]).toMatchObject({
      url: 'http://localhost:8080/api/v2/auth/login',
      method: 'POST',
      headers: { Referer: 'http://localhost:8080' },
      body: { kind: 'form', fields: { username: 'admin', password: 'secret' } },
      timeoutMs: 20000,
    });
  });

  it('does not ask for the stored password when one was given', async () => {
    loggedIn();

    await loginServer('s1', 'u', 'p');

    expect(platform.servers.getPassword).not.toHaveBeenCalled();
  });

  it('asks what the server is at every login, since it may have been updated', async () => {
    loggedIn();
    vi.mocked(platform.servers.getConnectionInfo).mockReturnValue({
      exportAvailable: 1,
      webapiVersion: '2.11.2',
      qbVersion: 'v5.0.1',
    });
    vi.mocked(refreshServerInfo).mockClear();

    await loginServer('s1');
    expect(refreshServerInfo).toHaveBeenCalledExactlyOnceWith('s1');

    vi.mocked(refreshServerInfo).mockRejectedValueOnce(new Error('boom'));
    await expect(loginServer('s1')).resolves.toEqual({ loggedIn: true });
  });

  it('reports nothing on a re-login', async () => {
    loggedIn();

    await qbRelogin('s1');

    expect(getCookieJar().get('s1')).toBe('SID=fresh');
    expect(platform.events.session).not.toHaveBeenCalled();
  });

  it('removes the cookie and reports the logout', () => {
    expect(logoutServer('s1')).toEqual({ loggedOut: true });

    expect(getCookieJar().has('s1')).toBe(false);
    expect(platform.events.session).toHaveBeenCalledWith('s1', 'logged-out');
  });
});
