import { IconDefinition } from '@fortawesome/fontawesome-svg-core';

export interface BbAction {
  id: string;
  labelKey: string;
  labelParams?: Record<string, unknown>;
  icon?: IconDefinition;
  disabled?: boolean;
  /** Native tooltip, e.g. why the action is disabled. */
  titleKey?: string;
  danger?: boolean;
  /** A line before it: it does something of another kind than the ones in front. */
  separated?: boolean;
  run?: () => void;
  /** Opens a submenu instead of running. */
  groups?: BbActionGroup[];
}

export interface BbActionGroup {
  id: string;
  labelKey?: string;
  actions: BbAction[];
}
