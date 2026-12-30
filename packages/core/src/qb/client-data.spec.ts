import { beforeEach, describe, expect, it, vi } from 'vitest';
import { load, store } from './client-data.js';
import { QbBridgeError } from './errors.js';

const mockQbCall = vi.hoisted(() => vi.fn());
vi.mock('./client.js', () => ({ qbCall: mockQbCall }));

const sent = (): Record<string, unknown>[] =>
  mockQbCall.mock.calls.map(([, input]) => JSON.parse(input.form.data));

beforeEach(() => {
  mockQbCall.mockReset().mockResolvedValue({});
});

describe('client data', () => {
  it('loads everything without keys', async () => {
    mockQbCall.mockResolvedValue({ a: 1 });
    expect(await load('s1')).toEqual({ a: 1 });
    expect(mockQbCall).toHaveBeenCalledWith('s1', {
      method: 'POST',
      path: '/api/v2/clientdata/load',
      form: {},
    });
  });

  it('loads the given keys', async () => {
    await load('s1', ['a', 'b']);
    expect(mockQbCall.mock.calls[0][1].form).toEqual({ keys: '["a","b"]' });
  });

  it('is unsupported on a server without the endpoint', async () => {
    mockQbCall.mockRejectedValue(new QbBridgeError('NOT_FOUND', 'Not Found', 404));
    await expect(load('s1')).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await expect(store('s1', { a: 1 })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
  });

  it('passes other failures on', async () => {
    mockQbCall.mockRejectedValue(new QbBridgeError('CONFLICT', 'too large', 409));
    await expect(store('s1', { a: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('sends nothing when nothing changes', async () => {
    await store('s1', {});
    expect(mockQbCall).not.toHaveBeenCalled();
  });

  it('sends much data in more requests, the deleted keys first', async () => {
    const long = 'x'.repeat(120_000);
    await store('s1', { a: long, b: long, gone: null });
    expect(sent().map((data) => Object.keys(data))).toEqual([['gone', 'a'], ['b']]);
  });
});
