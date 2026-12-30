import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  NOTE_KEEP_MS,
  NOTE_MAX_LENGTH,
  TorrentNote,
  TorrentNotes,
} from '../models/torrent-notes.model';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';

type NoteMap = ReadonlyMap<string, TorrentNote>;

const NO_NOTES: NoteMap = new Map();

/** The user's notes for torrents. They are stored on this device, per server. */
@Injectable({ providedIn: 'root' })
export class TorrentNotesService {
  private readonly settings = inject(SettingsService);
  private readonly serverStore = inject(ServerStoreService);

  private readonly loaded = signal<{ serverId: string | null; notes: NoteMap }>({
    serverId: null,
    notes: NO_NOTES,
  });
  private queue: Promise<unknown> = Promise.resolve();

  /** The notes of the current server by hash. */
  public readonly notes = computed<NoteMap>(() => {
    const { serverId, notes } = this.loaded();
    return serverId === this.serverStore.currentServerId() ? notes : NO_NOTES;
  });

  constructor() {
    effect(() => {
      const serverId = this.serverStore.currentServerId();
      if (!serverId) return;
      this.enqueue(async () => this.publish(serverId, await this.read(serverId))).catch(
        (error: unknown) => console.error(TorrentNotesService.name, 'load', error),
      );
    });
  }

  public textOf(hash: string): string {
    return this.notes().get(hash)?.text ?? '';
  }

  /** An empty text deletes the note. */
  public set(hash: string, text: string, serverId = this.serverStore.currentServerId()) {
    const value = text.trim().slice(0, NOTE_MAX_LENGTH);
    return this.change(serverId, (notes) => {
      if (value === (notes.get(hash)?.text ?? '')) return false;
      if (value) notes.set(hash, { text: value, updatedAt: Date.now() });
      else notes.delete(hash);
      return true;
    });
  }

  public remove(hashes: Iterable<string>, serverId = this.serverStore.currentServerId()) {
    return this.change(serverId, (notes) => {
      let changed = false;
      for (const hash of hashes) changed = notes.delete(hash) || changed;
      return changed;
    });
  }

  /**
   * Deletes the notes of torrents that have been gone for long. Not at once, and not at all for an
   * empty list: a server that could not load its torrents has none either.
   */
  public prune(
    present: ReadonlySet<string>,
    serverId = this.serverStore.currentServerId(),
    now = Date.now(),
  ) {
    if (present.size === 0) return Promise.resolve();
    return this.change(serverId, (notes) => {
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
    });
  }

  /** Read-modify-write, one at a time, for the server the change was made on. */
  private change(
    serverId: string | null,
    mutate: (notes: Map<string, TorrentNote>) => boolean,
  ): Promise<void> {
    if (!serverId) return Promise.resolve();
    return this.enqueue(async () => {
      const notes = await this.read(serverId);
      if (!mutate(notes)) return;
      await this.settings.set(this.settingsId(serverId), {
        notes: Object.fromEntries(notes),
      } satisfies TorrentNotes);
      this.publish(serverId, notes);
    });
  }

  private publish(serverId: string, notes: NoteMap): void {
    if (serverId === this.serverStore.currentServerId()) this.loaded.set({ serverId, notes });
  }

  private async read(serverId: string): Promise<Map<string, TorrentNote>> {
    const stored = await this.settings.get<Partial<TorrentNotes>>(this.settingsId(serverId));
    return new Map(
      Object.entries(stored?.notes ?? {}).filter(([, note]) => typeof note?.text === 'string'),
    );
  }

  private settingsId(serverId: string): string {
    return `TorrentNotesService.${serverId}`;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }
}
