import type { HttpBody, HttpRequest, HttpResponse } from '@bitbutler/core/platform.js';
import FormData from 'form-data';

function encodeBody(body: HttpBody | undefined, headers: Record<string, string>) {
  if (!body) return undefined;
  if (body.kind === 'form') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    return new URLSearchParams(body.fields).toString();
  }

  const fd = new FormData();
  for (const part of body.parts) {
    if ('value' in part) fd.append(part.name, part.value);
    else fd.append(part.name, Buffer.from(part.data), { filename: part.filename });
  }
  const buffer = fd.getBuffer();
  Object.assign(headers, fd.getHeaders(), { 'Content-Length': String(buffer.length) });
  return buffer;
}

function readSetCookies(headers: Headers | undefined): string[] {
  if (typeof headers?.getSetCookie === 'function') return headers.getSetCookie();
  const joined = headers?.get('set-cookie');
  return joined ? [joined] : [];
}

/** The HTTP client of the desktop app: `CorePlatform.sendHttp` on top of `fetch`. */
export async function sendHttp(request: HttpRequest): Promise<HttpResponse> {
  const headers = { ...request.headers };
  const body = encodeBody(request.body, headers);

  const res = await fetch(request.url, {
    method: request.method,
    headers,
    body: body as BodyInit | undefined,
    signal: AbortSignal.timeout(request.timeoutMs),
  });

  return {
    status: res.status,
    statusText: res.statusText,
    contentType: res.headers?.get('content-type') ?? '',
    setCookies: readSetCookies(res.headers),
    body:
      request.responseType === 'bytes' && res.ok
        ? new Uint8Array(await res.arrayBuffer())
        : await res.text(),
  };
}
