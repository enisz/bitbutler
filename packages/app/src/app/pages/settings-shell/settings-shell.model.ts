import { Type } from '@angular/core';
import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { AppCommand } from '../../models/command.model';
import { Capability } from '../../services/platform.service';

export interface SettingsPaneDef {
  kind: 'pane';
  id: string;
  labelKey: string;
  descriptionKey: string;
  icon: IconDefinition;
  /** Where the values live: "on this device" or "on <server name>"; 'none' for nothing to store. */
  storage: 'device' | 'server' | 'none';
  /** Hidden when the platform cannot do this. */
  requires?: Capability;
  hideOnPhone?: boolean;
  /** Shows Restore defaults at the bottom of the pane. */
  hasDefaults?: boolean;
  /** A list with an action bar: on a narrow window it fills the height, the bar at the bottom. */
  fillHeight?: boolean;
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
  command: AppCommand;
}

export type SettingsEntry = SettingsPaneDef | SettingsActionDef;

export interface SettingsNavGroup {
  labelKey: string;
  labelParams?: () => Record<string, string>;
  entries: SettingsEntry[];
}

export interface SettingsPageConfig {
  basePath: '/pages/settings';
  titleKey: string;
  groups: SettingsNavGroup[];
}

export type SettingsPageStatus = 'loading' | 'ready' | 'error';
