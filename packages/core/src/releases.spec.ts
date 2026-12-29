import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setCorePlatform } from './platform.js';
import { checkForUpdate } from './releases.js';
import { createFakePlatform } from './testing/fake-platform.js';

const release = (tag_name: string, published_at: string | null = '2026-01-01T00:00:00Z') => ({
  tag_name,
  published_at,
  created_at: '2025-01-01T00:00:00Z',
  draft: false,
  prerelease: false,
});

describe('checkForUpdate', () => {
  const sendHttp = vi.fn();
  const answer = (releases: unknown, status = 200) =>
    sendHttp.mockResolvedValue({ status, body: JSON.stringify(releases) });

  beforeEach(() => {
    sendHttp.mockReset();
    setCorePlatform({ ...createFakePlatform(), sendHttp });
  });

  it('finds the newer releases, the newest first', async () => {
    answer([release('v2.0.0', '2026-01-01T00:00:00Z'), release('v3.0.0', '2026-06-01T00:00:00Z')]);
    const result = await checkForUpdate('1.0.0');
    expect(result).toMatchObject({ updateAvailable: true, currentVersion: '1.0.0' });
    expect(result.releases?.map((r) => r.tag_name)).toEqual(['v3.0.0', 'v2.0.0']);
    expect(sendHttp).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        url: 'https://api.github.com/repos/enisz/bitbutler/releases?per_page=100',
      }),
    );
  });

  it('compares versions as numbers', async () => {
    answer([release('v2.0.10')]);
    expect((await checkForUpdate('2.0.9')).updateAvailable).toBe(true);
  });

  it.each([
    ['nothing at all', []],
    ['a draft', [{ ...release('v2.0.0'), draft: true }]],
    ['a prerelease', [{ ...release('v2.0.0-beta.1'), prerelease: true }]],
    ['the same and an older version', [release('v1.0.0'), release('v0.9.0')]],
    ['a tag that is not a version', [release('not-a-version')]],
  ])('finds no update in %s', async (_name, releases) => {
    answer(releases);
    expect(await checkForUpdate('1.0.0')).toEqual({
      updateAvailable: false,
      currentVersion: '1.0.0',
    });
  });

  it('returns a failure as an answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendHttp.mockRejectedValue(new TypeError('fetch failed'));
    expect(await checkForUpdate('1.0.0')).toEqual({
      updateAvailable: false,
      error: 'fetch failed',
    });

    answer({ message: 'rate limit exceeded' }, 403);
    expect((await checkForUpdate('1.0.0')).error).toBe('GitHub answered with status 403.');
  });
});
