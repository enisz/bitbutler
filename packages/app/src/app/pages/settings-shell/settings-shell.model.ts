import { Type } from '@angular/core';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { AppCommand } from '../../models/command.model';
import { Capability } from '../../services/platform.service';

export interface SettingsPaneDef {
  kind: 'pane';
  id: string;
  labelKey: string;
  /** A line on top of the pane; left out when the pane needs no introduction. */
  descriptionKey?: string;
  icon: IconDefinition;
  /** Hidden when the platform cannot do this. */
  requires?: Capability;
  hideOnPhone?: boolean;
  /**
   * A list with an action bar: on a narrow window it fills the height, the bar at the bottom.
   * 'always' fills at every width (the server cards' touch bar sits at the bottom on a tablet too).
   */
  fillHeight?: boolean | 'always';
  /** Built only once the server's qBittorrent preferences are loaded. */
  requiresPreferences?: boolean;
  loadComponent: () => Promise<Type<unknown>>;
}

/** A menu entry that does something instead of opening a pane. */
export interface SettingsActionDef {
  kind: 'action';
  id: string;
  labelKey: string;
  icon: IconDefinition;
  requires?: Capability;
  danger?: boolean;
  /** Hidden without a signed-in server. */
  requiresServer?: boolean;
  command: AppCommand;
}

export type SettingsEntry = SettingsPaneDef | SettingsActionDef;

export interface SettingsNavGroup {
  labelKey: string;
  labelParams?: () => Record<string, string>;
  /** Hidden without a signed-in server. */
  requiresServer?: boolean;
  entries: SettingsEntry[];
}

export interface SettingsPageConfig {
  basePath: '/pages/settings';
  titleKey: string;
  groups: SettingsNavGroup[];
}

export type SettingsPageStatus = 'loading' | 'ready' | 'error';
