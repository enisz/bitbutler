import type { ColumnState } from 'ag-grid-community';

export interface PeerLogGridSettings {
  /** Empty until the user changes a column. */
  columnState: ColumnState[];
}

export const DEFAULT_PEER_LOG_GRID_SETTINGS: PeerLogGridSettings = { columnState: [] };
