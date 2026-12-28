import type { NewServer } from '@bitbutler/shared';
import { requireNonEmptyHost, requirePort, requireString } from './server-validation.js';

// The rules for a stored server. Passwords stay plain here; encrypting them is the platform's job.

export function normalizeNewServer(input: unknown): NewServer & { id?: string } {
  if (!input || typeof input !== 'object') {
    throw new Error('Invalid server payload.');
  }

  const i = input as Record<string, unknown>;

  const name = requireString(i['name'], 'name');
  const host = requireNonEmptyHost(i['host'], 'host');
  const protocol =
    i['protocol'] === 'https' || i['useHttps'] === true ? ('https' as const) : ('http' as const);
  const port = requirePort(i['port'], 'port');
  const username = typeof i['username'] === 'string' ? i['username'] : '';
  const password = typeof i['password'] === 'string' ? i['password'] : '';
  const auto_login = Boolean(i['auto_login'] ?? i['autoLogin'] ?? false);
  const id = i['id'] ? requireString(i['id'], 'id') : undefined;

  return { id, name, host, protocol, port, username, password, auto_login };
}

export type ServerChanges = Partial<Omit<NewServer, 'password'>> & { password?: string | null };

/** `password` is there only if the input has one; empty becomes null. */
export function normalizeServerChanges(input: Record<string, unknown>): ServerChanges {
  const out: Record<string, unknown> = {};

  if ('name' in input) out['name'] = requireString(input['name'], 'name');
  if ('host' in input) out['host'] = requireNonEmptyHost(input['host'], 'host');

  if ('protocol' in input || 'useHttps' in input) {
    out['protocol'] =
      input['protocol'] === 'https' || input['useHttps'] === true ? 'https' : 'http';
  }

  if ('port' in input) out['port'] = requirePort(input['port'], 'port');
  if ('username' in input)
    out['username'] = typeof input['username'] === 'string' ? input['username'] : '';
  if ('password' in input) out['password'] = input['password'] || null;

  if ('auto_login' in input || 'autoLogin' in input) {
    out['auto_login'] = Boolean(input['auto_login'] ?? input['autoLogin']);
  }

  return out as ServerChanges;
}

/** True when host, port, protocol or useHttps is among the changes. */
export function changesConnection(input: Record<string, unknown>): boolean {
  return ['host', 'port', 'protocol', 'useHttps'].some((key) => key in input);
}
