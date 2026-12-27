/** The view a URL belongs to ("torrent-list", "settings"), or null outside the views. */
export function activeViewId(url: string): string | null {
  return url.match(/^\/pages\/([^/?#]+)/)?.[1] ?? null;
}
