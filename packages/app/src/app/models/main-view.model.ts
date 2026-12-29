/** The views of the main page; the ids are those of the View menu and of the routes. */
export type MainView = 'torrent-list' | 'overview';

export const MAIN_VIEWS: readonly string[] = ['torrent-list', 'overview'] satisfies MainView[];
