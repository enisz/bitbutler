import type { Release, UpdateCheckResponse } from '@bitbutler/shared';
import semver from 'semver';
import { getCorePlatform } from './platform.js';

const RELEASES_URL = 'https://api.github.com/repos/enisz/bitbutler/releases?per_page=100';
const TIMEOUT_MS = 20_000;

/** Looks for releases on GitHub that are newer than `currentVersion`, the newest first. */
export async function checkForUpdate(currentVersion: string): Promise<UpdateCheckResponse> {
  try {
    const newer = (await fetchReleases())
      .filter((r) => !r.draft && !r.prerelease)
      .filter((r) => semver.valid(r.tag_name) && semver.gt(r.tag_name, currentVersion))
      .sort((a, b) => publishedAt(b) - publishedAt(a));
    return newer.length > 0
      ? { updateAvailable: true, currentVersion, releases: newer }
      : { updateAvailable: false, currentVersion };
  } catch (error) {
    console.error('Update check failed:', (error as Error).message);
    return { updateAvailable: false, error: (error as Error).message };
  }
}

async function fetchReleases(): Promise<Release[]> {
  const res = await getCorePlatform().sendHttp({
    url: RELEASES_URL,
    method: 'GET',
    // GitHub refuses requests without a user agent.
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'BitButler' },
    responseType: 'text',
    timeoutMs: TIMEOUT_MS,
  });
  if (res.status !== 200) throw new Error(`GitHub answered with status ${res.status}.`);
  return JSON.parse(res.body as string) as Release[];
}

function publishedAt(release: Release): number {
  return new Date(release.published_at ?? release.created_at).getTime();
}
