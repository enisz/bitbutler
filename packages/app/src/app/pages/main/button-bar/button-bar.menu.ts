import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { AddTorrentEntry } from '../add-torrent-entries';

export type ToolbarVariant =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'info'
  | 'warning'
  | 'danger';

export type ToolbarEntry = ToolbarAction | ToolbarDivider;

export interface ToolbarAction {
  kind: 'action';
  id: string;
  label: string;
  icon?: IconDefinition;
  disabled?: boolean;
  variant?: ToolbarVariant;
  /** Queue buttons hide when the toolbar is narrow; the tablet selection bar still has them. */
  group?: 'queue';
  /** Shown in a menu on an arrow right after the button. */
  menu?: AddTorrentEntry[];
}

export interface ToolbarDivider {
  kind: 'divider';
  group?: 'queue';
}
