import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import type { GridApi, IRowNode, PostSortRowsParams } from 'ag-grid-community';
import { Torrent } from '../../../models/torrent.model';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { TorrentGroup, groupKey } from '../../../utils/torrent-groups';

/** No torrent has a hash like this. */
const ROW_PREFIX = 'group:';

/** The key of a group from its heading row, null for a torrent. */
export function groupKeyOfRow(row: Torrent | null | undefined): string | null {
  return row?.hash.startsWith(ROW_PREFIX) ? row.hash.slice(ROW_PREFIX.length) : null;
}

export const isGroupRow = (row: Torrent | null | undefined): boolean => groupKeyOfRow(row) !== null;

/**
 * Groups the rows of the grid, which cannot do that by itself in its free edition. The headings are
 * rows among the torrents: they pass every filter, cannot be selected, and `postSortRows` puts
 * them in front of their torrents.
 */
@Injectable()
export class GridGroupsService {
  private readonly listState = inject(TorrentListStateService);
  private api: GridApi<Torrent> | null = null;

  public readonly by = this.listState.group;

  private readonly _groups = signal<ReadonlyMap<string, TorrentGroup<unknown>>>(new Map());
  /** What the headings show. */
  public readonly groups = this._groups.asReadonly();

  constructor() {
    // Another language can change the order too.
    effect(() => {
      this.listState.closedGroups();
      this.listState.groupsOf([], (row: Torrent) => row);
      this.refresh();
    });
  }

  public init(api: GridApi<Torrent>): void {
    this.api = api;
  }

  /** Puts the rows in order again. */
  public refresh(): void {
    untracked(() => {
      if (this.by()) this.api?.refreshClientSideRowModel('sort');
    });
  }

  public toggle(key: string): void {
    void this.listState.toggleGroup(key);
  }

  public isClosed(torrent: Torrent): boolean {
    const by = this.by();
    return by !== null && this.listState.closedGroups().has(groupKey(torrent, by));
  }

  /** Opens the group of a torrent, so it has a visible row. */
  public async reveal(torrent: Torrent): Promise<void> {
    await this.listState.openGroupOf(torrent);
    this.refresh();
  }

  /** The heading rows that these torrents need. */
  public headings(torrents: readonly Torrent[]): Torrent[] {
    const by = this.by();
    if (!by) return [];
    const keys = new Set(torrents.map((torrent) => groupKey(torrent, by)));
    return [...keys].map((key) => ({ hash: ROW_PREFIX + key }) as Torrent);
  }

  /** The number of torrents that the filters show, null when the list is not grouped. */
  public count(): number | null {
    if (!this.by()) return null;
    let count = 0;
    for (const group of this._groups().values()) count += group.items.length;
    return count;
  }

  /** For the grid option of this name: changes the array of the rows in place. */
  public readonly postSortRows = ({ nodes }: PostSortRowsParams<Torrent>): void =>
    untracked(() => {
      if (!this.by()) return;
      const headings = new Map<string, IRowNode<Torrent>>();
      const rows: IRowNode<Torrent>[] = [];
      for (const node of nodes) {
        const key = groupKeyOfRow(node.data);
        if (key === null) rows.push(node);
        else headings.set(key, node);
      }

      const groups = this.listState.groupsOf(rows, (node) => node.data!);
      nodes.length = 0;
      for (const group of groups) {
        const heading = headings.get(group.key);
        if (heading) nodes.push(heading);
        if (group.closed) continue;
        for (const row of group.items) nodes.push(row);
      }
      this._groups.set(new Map(groups.map((group) => [group.key, group])));
    });
}
