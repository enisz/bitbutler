import { Injectable, computed } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import {
  NOTE_KEEP_MS,
  NOTE_MAX_LENGTH,
  TorrentNote,
  TorrentNotes,
} from '../models/torrent-notes.model';
import { ServerDataService } from './server-data.service';

type NoteMap = ReadonlyMap<string, TorrentNote>;

const NO_NOTES: NoteMap = new Map();
const KEY = 'note_';

/** The user's notes for torrents. */
@Injectable({ providedIn: 'root' })
export class TorrentNotesService extends ServerDataService<NoteMap> {
  protected readonly SERVICE = 'TorrentNotesService';

  /** The notes of the current server by hash. */
  public readonly notes = computed(() => this.data() ?? NO_NOTES);

  public textOf(hash: string): string {
    return this.notes().get(hash)?.text ?? '';
  }

  /** An empty text deletes the note. */
  public set(hash: string, text: string, serverId?: string | null): Promise<void> {
    const value = text.trim().slice(0, NOTE_MAX_LENGTH);
    return this.changeNotes((notes) => {
      if (value === (notes.get(hash)?.text ?? '')) return false;
      if (value) notes.set(hash, { text: value, updatedAt: Date.now() });
      else notes.delete(hash);
      return true;
    }, serverId);
  }

  public remove(hashes: Iterable<string>, serverId?: string | null): Promise<void> {
    return this.changeNotes((notes) => {
      let changed = false;
      for (const hash of hashes) changed = notes.delete(hash) || changed;
      return changed;
    }, serverId);
  }

  /**
   * Deletes the notes of torrents that have been gone for long. Not at once, and not at all for an
   * empty list: a server that could not load its torrents has none either.
   */
  public prune(
    present: ReadonlySet<string>,
    serverId?: string | null,
    now = Date.now(),
  ): Promise<void> {
    if (present.size === 0) return Promise.resolve();
    return this.changeNotes((notes) => {
      let changed = false;
      for (const [hash, note] of [...notes]) {
        const { missingSince, ...rest } = note;
        if (present.has(hash)) {
          if (missingSince === undefined) continue;
          notes.set(hash, rest);
        } else if (missingSince === undefined) {
          notes.set(hash, { ...rest, missingSince: now });
        } else if (now - missingSince >= NOTE_KEEP_MS) {
          notes.delete(hash);
        } else continue;
        changed = true;
      }
      return changed;
    }, serverId);
  }

  protected parse(stored: unknown): NoteMap {
    const notes = (stored as Partial<TorrentNotes> | null)?.notes ?? {};
    return new Map(Object.entries(notes).filter(([, note]) => typeof note?.text === 'string'));
  }

  protected serialize(notes: NoteMap): TorrentNotes {
    return { notes: Object.fromEntries(notes) };
  }

  protected merge(local: NoteMap, remote: NoteMap): NoteMap {
    const notes = new Map(remote);
    for (const [hash, note] of local) {
      const other = remote.get(hash);
      if (!other || note.updatedAt > other.updatedAt) notes.set(hash, note);
    }
    return notes;
  }

  public toEntries(notes: NoteMap): QbClientData {
    return Object.fromEntries([...notes].map(([hash, note]) => [KEY + hash, note]));
  }

  protected fromEntries(entries: QbClientData): NoteMap {
    const notes = Object.entries(entries).filter(([key]) => key.startsWith(KEY));
    return this.parse({
      notes: Object.fromEntries(notes.map(([key, note]) => [key.slice(KEY.length), note])),
    });
  }

  private changeNotes(
    mutate: (notes: Map<string, TorrentNote>) => boolean,
    serverId?: string | null,
  ): Promise<void> {
    return this.change((current) => {
      const notes = new Map(current);
      return mutate(notes) ? notes : null;
    }, serverId);
  }
}
