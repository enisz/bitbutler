/** The views of the main page; the ids are those of the View menu and of the routes. */
export type MainView = 'torrent-list' | 'overview' | 'rss';

export const MAIN_VIEWS: readonly MainView[] = ['torrent-list', 'overview', 'rss'];

export function isMainView(value: unknown): value is MainView {
  return MAIN_VIEWS.includes(value as MainView);
}
