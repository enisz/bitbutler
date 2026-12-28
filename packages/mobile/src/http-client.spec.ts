import type { HttpRequest } from '@bitbutler/core/platform.js';
import type { HttpOptions } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fromBase64 } from './base64.js';
import { createSendHttp } from './http-client.js';
import { type ServerReply, createNativeHttp } from './testing/native-http.js';

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_, i) => i);

function request(overrides: Partial<HttpRequest> = {}): HttpRequest {
  return {
    url: 'http://nas:8080/api',
    method: 'GET',
    headers: { Cookie: 'SID=abc' },
    responseType: 'text',
    timeoutMs: 20_000,
    ...overrides,
  };
}

async function sent(overrides: Partial<HttpRequest>): Promise<HttpOptions> {
  let options: HttpOptions | undefined;
  const http = createNativeHttp((o) => {
    options = o;
    return { status: 200 };
  });
  await createSendHttp(http)(request(overrides));
  return options!;
}

function answer(reply: ServerReply, overrides: Partial<HttpRequest> = {}) {
  return createSendHttp(createNativeHttp(() => reply))(request(overrides));
}

describe('createSendHttp', () => {
  afterEach(() => vi.useRealTimers());

  it('returns text as it came', async () => {
    const res = await answer({
      status: 200,
      headers: [['Content-Type', 'text/plain; charset=UTF-8']],
      body: 'v5.1.0 - ő\n',
    });
    expect(res).toMatchObject({ status: 200, statusText: '', body: 'v5.1.0 - ő\n' });
  });

  it.each([200, 409])('turns parsed JSON back into text (status %i)', async (status) => {
    const value = { a: [1, 2.5, 'x'], b: null };
    const res = await answer({
      status,
      headers: [['Content-Type', 'application/json']],
      body: JSON.stringify(value),
    });
    expect(typeof res.body).toBe('string');
    expect(JSON.parse(res.body as string)).toEqual(value);
  });

  it('returns bytes when asked for', async () => {
    const res = await answer(
      { status: 200, headers: [['Content-Type', 'application/x-bittorrent']], body: ALL_BYTES },
      { responseType: 'bytes' },
    );
    expect(res.body).toEqual(ALL_BYTES);
  });

  it('returns the text of an error for a bytes request', async () => {
    const res = await answer({ status: 404, body: 'Not Found' }, { responseType: 'bytes' });
    expect(res.body).toBe('Not Found');
  });

  it('finds headers in any letter case', async () => {
    const res = await answer({
      status: 200,
      headers: [
        ['content-type', 'text/plain'],
        ['SET-COOKIE', 'SID=a; HttpOnly'],
        ['SET-COOKIE', 'x=y'],
      ],
    });
    expect(res.contentType).toBe('text/plain');
    expect(res.setCookies).toEqual(['SID=a; HttpOnly, x=y']);
  });

  it('has no cookies when none came', async () => {
    expect((await answer({ status: 200 })).setCookies).toEqual([]);
  });

  it('sends a form', async () => {
    const fields = { username: 'a&b', password: 'ő =' };
    const options = await sent({ method: 'POST', body: { kind: 'form', fields } });
    expect(options.data).toBe(new URLSearchParams(fields).toString());
    expect(options.headers).toEqual({
      Cookie: 'SID=abc',
      'Content-Type': 'application/x-www-form-urlencoded',
    });
  });

  it('sends multipart byte for byte', async () => {
    const filename = 'á "b".torrent';
    const options = await sent({
      method: 'POST',
      body: {
        kind: 'multipart',
        parts: [
          { name: 'savepath', value: '/ő' },
          { name: 'torrents', filename, data: ALL_BYTES },
        ],
      },
    });
    expect(options.dataType).toBe('file');

    const form = await new Response(fromBase64(options.data) as Uint8Array<ArrayBuffer>, {
      headers: { 'Content-Type': options.headers!['Content-Type'] },
    }).formData();
    expect(form.get('savepath')).toBe('/ő');
    const file = form.get('torrents') as File;
    expect(file.name).toBe(filename);
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(ALL_BYTES);
  });

  it('sends no body and no Content-Type for a GET', async () => {
    const options = await sent({});
    expect(options.data).toBeUndefined();
    expect(options.headers).toEqual({ Cookie: 'SID=abc' });
    expect(options).toMatchObject({
      responseType: 'arraybuffer',
      connectTimeout: 20_000,
      readTimeout: 20_000,
    });
  });

  it('rejects with a TypeError when the host cannot be reached', async () => {
    const http = {
      request: () =>
        Promise.reject(Object.assign(new Error('Failed to connect'), { code: 'ConnectException' })),
    };
    const error = await createSendHttp(http)(request()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TypeError);
    expect((error as Error).message).toBe('Failed to connect');
  });

  it('rejects with a TimeoutError when the native client times out', async () => {
    const http = {
      request: () =>
        Promise.reject(Object.assign(new Error('timeout'), { code: 'SocketTimeoutException' })),
    };
    await expect(createSendHttp(http)(request())).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('rejects with a TimeoutError when the request never ends', async () => {
    vi.useFakeTimers();
    const http = { request: () => new Promise<never>(() => undefined) };
    const result = expect(createSendHttp(http)(request())).rejects.toMatchObject({
      name: 'TimeoutError',
    });
    await vi.advanceTimersByTimeAsync(20_000);
    await result;
  });

  it('leaves no timer behind', async () => {
    vi.useFakeTimers();
    await answer({ status: 200 });
    expect(vi.getTimerCount()).toBe(0);
  });
});
