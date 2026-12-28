import type {
  CorePlatform,
  HttpBody,
  HttpResponse,
  MultipartPart,
} from '@bitbutler/core/platform.js';
import type { CapacitorHttp, HttpResponse as NativeResponse } from '@capacitor/core';
import { fromBase64, toBase64 } from './base64.js';

export type NativeHttp = Pick<typeof CapacitorHttp, 'request'>;

/** The HTTP client of the phone: `CorePlatform.sendHttp` on top of CapacitorHttp. */
export function createSendHttp(http: NativeHttp): CorePlatform['sendHttp'] {
  return async (request) => {
    const { contentType, ...body } = encodeBody(request.body);
    const pending = http.request({
      url: request.url,
      method: request.method,
      headers: contentType
        ? { ...request.headers, 'Content-Type': contentType }
        : { ...request.headers },
      ...body,
      // The only type that hands over the body untouched; 'text' rewrites the line breaks.
      responseType: 'arraybuffer',
      connectTimeout: request.timeoutMs,
      readTimeout: request.timeoutMs,
    });

    const res = await withTimeout(pending, request.timeoutMs).catch((err: unknown) => {
      throw toHttpError(err);
    });
    return toHttpResponse(res, request.responseType);
  };
}

function encodeBody(body: HttpBody | undefined): {
  contentType?: string;
  data?: string;
  dataType?: 'file';
} {
  if (!body) return {};
  if (body.kind === 'form') {
    return {
      contentType: 'application/x-www-form-urlencoded',
      data: new URLSearchParams(body.fields).toString(),
    };
  }
  // The native multipart writer drops the non-ASCII letters of file names, so the body is built
  // here and sent as it is ('file' means base64 of the raw body).
  const boundary = `----BitButler${crypto.randomUUID()}`;
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    data: toBase64(encodeMultipart(body.parts, boundary)),
    dataType: 'file',
  };
}

function encodeMultipart(parts: MultipartPart[], boundary: string): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  for (const part of parts) {
    const disposition = `--${boundary}\r\nContent-Disposition: form-data; name="${quote(part.name)}"`;
    if ('value' in part) {
      chunks.push(encoder.encode(`${disposition}\r\n\r\n${part.value}\r\n`));
    } else {
      chunks.push(
        encoder.encode(
          `${disposition}; filename="${quote(part.filename)}"\r\n` +
            'Content-Type: application/octet-stream\r\n\r\n',
        ),
        part.data,
        encoder.encode('\r\n'),
      );
    }
  }
  chunks.push(encoder.encode(`--${boundary}--\r\n`));

  const out = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Escapes a name in a part header, as browsers do. */
function quote(name: string): string {
  return name.replace(/"/g, '%22').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function toHttpResponse(res: NativeResponse, responseType: 'text' | 'bytes'): HttpResponse {
  const cookies = findHeader(res, 'set-cookie');
  const contentType = findHeader(res, 'content-type');
  return {
    status: res.status,
    statusText: '',
    contentType,
    setCookies: cookies ? [cookies] : [],
    body: decodeBody(res, contentType, responseType),
  };
}

function findHeader(res: NativeResponse, name: string): string {
  const entry = Object.entries(res.headers ?? {}).find(([key]) => key.toLowerCase() === name);
  return entry?.[1] ?? '';
}

function decodeBody(
  res: NativeResponse,
  contentType: string,
  responseType: 'text' | 'bytes',
): string | Uint8Array {
  const data: unknown = res.data;
  // JSON is always parsed on the native side; what it could not parse comes as text.
  if (typeof data !== 'string') return JSON.stringify(data ?? null);
  if (contentType.includes('application/json') || res.status >= 400) return data;

  const bytes = fromBase64(data);
  return responseType === 'bytes' ? bytes : new TextDecoder().decode(bytes);
}

// The native read timeout starts again with every piece of data, so the whole request gets one too.
async function withTimeout<T>(pending: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(timeoutError()), timeoutMs);
  });
  try {
    return await Promise.race([pending, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function timeoutError(): DOMException {
  return new DOMException('The operation was aborted due to timeout', 'TimeoutError');
}

// CapacitorHttp rejects with the name of the Java exception as the code.
function toHttpError(err: unknown): unknown {
  const { name, code } = (err ?? {}) as { name?: string; code?: string };
  if (name === 'TimeoutError') return err;
  if (code === 'SocketTimeoutException') return timeoutError();
  return new TypeError(err instanceof Error ? err.message : String(err), { cause: err });
}
