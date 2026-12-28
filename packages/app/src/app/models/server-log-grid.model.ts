import type { ColumnState } from 'ag-grid-community';

export interface ServerLogGridSettings {
  /** Empty until the user changes a column. */
  columnState: ColumnState[];
}

export const DEFAULT_SERVER_LOG_GRID_SETTINGS: ServerLogGridSettings = { columnState: [] };
