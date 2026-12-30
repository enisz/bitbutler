/** Short enough for the tooltip to show all of it. */
export const NOTE_MAX_LENGTH = 250;

/** How long the note of a torrent that is gone from the server is kept. */
export const NOTE_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export interface TorrentNote {
  text: string;
  updatedAt: number;
  /** When the server first listed its torrents without this one. */
  missingSince?: number;
}

/** What is stored for one server, by torrent hash. */
export interface TorrentNotes {
  notes: Record<string, TorrentNote>;
}
