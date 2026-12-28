import { Routes } from '@angular/router';
import { settingsPaneGuard } from '../../guards/server-session.guard';

/**
 * The panes are componentless children of the settings route, so the page stays alive between
 * the menu and a pane.
 */
export const SETTINGS_CHILD_ROUTES: Routes = [
  { path: '', children: [] },
  { path: 'torrent-list-grid', redirectTo: 'torrent-list' },
  { path: ':pane', canActivate: [settingsPaneGuard], children: [] },
];
