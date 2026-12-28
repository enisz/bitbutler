import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sendHttp } from './http-client.js';

interface Received {
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

const BYTES = Uint8Array.from({ length: 256 }, (_v, i) => i);

let received: Received;
let server: http.Server;
let base: string;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      received = { headers: req.headers, body: Buffer.concat(chunks) };
      switch (req.url) {
        case '/cookies':
          res.setHeader('Set-Cookie', ['a=1; Path=/', 'SID=two; HttpOnly']);
          res.end('ok');
          break;
        case '/forbidden':
          res.writeHead(403, { 'Content-Type': 'text/plain' });
          res.end('banned');
          break;
        case '/bytes':
          res.end(Buffer.from(BYTES));
          break;
        case '/json':
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"a": 1}');
          break;
        case '/silent':
          break;
        default:
          res.end('ok');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const request = (path: string, extra: Partial<Parameters<typeof sendHttp>[0]> = {}) =>
  sendHttp({
    url: base + path,
    method: 'GET',
    headers: {},
    responseType: 'text',
    timeoutMs: 5000,
    ...extra,
  });

describe('sendHttp', () => {
  it('sends a form body and the given headers unchanged', async () => {
    await request('/', {
      method: 'POST',
      headers: { Cookie: 'SID=x', Referer: 'http://qb:8080', Origin: 'http://qb:8080' },
      body: { kind: 'form', fields: { a: '1', b: 'x y' } },
    });

    expect(received.body.toString()).toBe('a=1&b=x+y');
    expect(received.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(received.headers.cookie).toBe('SID=x');
    expect(received.headers.referer).toBe('http://qb:8080');
    expect(received.headers.origin).toBe('http://qb:8080');
  });

  it('sends multipart parts byte for byte, with the length of the body', async () => {
    await request('/', {
      method: 'POST',
      body: {
        kind: 'multipart',
        parts: [
          { name: 'category', value: 'tv' },
          { name: 'torrents', filename: 'á.torrent', data: BYTES },
        ],
      },
    });

    expect(received.headers['content-type']).toContain('multipart/form-data; boundary=');
    expect(received.body.includes(Buffer.from(BYTES))).toBe(true);
    expect(received.body.includes(Buffer.from('filename="á.torrent"'))).toBe(true);
    expect(received.body.includes(Buffer.from('name="category"\r\n\r\ntv\r\n'))).toBe(true);
    expect(received.headers['content-length']).toBe(String(received.body.length));
  });

  it('returns every Set-Cookie header', async () => {
    const res = await request('/cookies');

    expect(res.setCookies).toEqual(['a=1; Path=/', 'SID=two; HttpOnly']);
  });

  it('resolves an error status with the text body, also when bytes were asked for', async () => {
    const res = await request('/forbidden', { responseType: 'bytes' });

    expect(res).toMatchObject({ status: 403, statusText: 'Forbidden', body: 'banned' });
  });

  it('returns the bytes unchanged', async () => {
    const res = await request('/bytes', { responseType: 'bytes' });

    expect(res.status).toBe(200);
    expect(Buffer.from(res.body as Uint8Array).equals(Buffer.from(BYTES))).toBe(true);
  });

  it('returns JSON as the raw text', async () => {
    const res = await request('/json');

    expect(res.contentType).toBe('application/json');
    expect(res.body).toBe('{"a": 1}');
  });

  it('rejects with a TimeoutError when the server never answers', async () => {
    await expect(request('/silent', { timeoutMs: 50 })).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('rejects with a TypeError when the port is closed', async () => {
    const closed = http.createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address() as AddressInfo;
    await new Promise((resolve) => closed.close(resolve));

    await expect(
      sendHttp({
        url: `http://127.0.0.1:${port}/`,
        method: 'GET',
        headers: {},
        responseType: 'text',
        timeoutMs: 5000,
      }),
    ).rejects.toBeInstanceOf(TypeError);
  });
});
