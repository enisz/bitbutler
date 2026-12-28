import type { HttpHeaders, HttpOptions } from '@capacitor/core';
import { toBase64 } from '../base64.js';
import type { NativeHttp } from '../http-client.js';

export interface ServerReply {
  status: number;
  headers?: [string, string][];
  body?: string | Uint8Array;
}

/** Answers like CapacitorHttp on Android: what it does to a body depends on type and status. */
export function createNativeHttp(
  handler: (options: HttpOptions) => ServerReply | Promise<ServerReply>,
): NativeHttp {
  return {
    async request(options) {
      const reply = await handler(options);
      const headers: HttpHeaders = {};
      for (const [name, value] of reply.headers ?? []) {
        headers[name] = name in headers ? `${headers[name]}, ${value}` : value;
      }
      return { status: reply.status, headers, url: options.url, data: readData(reply, headers) };
    },
  };
}

function readData(reply: ServerReply, headers: HttpHeaders): unknown {
  const body = reply.body ?? '';
  const text = typeof body === 'string' ? body : new TextDecoder().decode(body);
  const type = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type');
  if (type?.[1].includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  if (reply.status >= 400) return text;
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  return toBase64(bytes).replace(/.{1,76}/g, '$&\n');
}
