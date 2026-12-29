import { Injectable, computed, inject } from '@angular/core';
import { groupBySharedFiles, idleGroups, isFailed, isStuck } from '../utils/torrent-stats';
import { TorrentStoreService } from './torrent-store.service';

/** Findings about all torrents of the server that more than one place shows. */
@Injectable({ providedIn: 'root' })
export class TorrentStatsService {
  private readonly torrentStore = inject(TorrentStoreService);

  public readonly failed = computed(() => this.torrentStore.torrentsArray().filter(isFailed));

  public readonly stuck = computed(() => {
    const now = Date.now();
    return this.torrentStore.torrentsArray().filter((t) => isStuck(t, now));
  });

  /** The torrents that need attention. */
  public readonly problemCount = computed(() => this.failed().length + this.stuck().length);

  /** All torrents, those with the same files together. */
  public readonly fileGroups = computed(() =>
    groupBySharedFiles(this.torrentStore.torrentsArray()),
  );

  public readonly idle = computed(() => idleGroups(this.fileGroups(), Date.now()));
}
