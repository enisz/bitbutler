import { IconDefinition } from '@fortawesome/fontawesome-svg-core';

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
}

export interface ToolbarDivider {
  kind: 'divider';
  group?: 'queue';
}
