import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import {
  SETTINGS_PAGE_BASE_PATH,
  buildSettingsPageConfig,
  serverBoundPaneIds,
} from '../pages/settings/settings-page.config';
import { ServerStoreService } from '../services/server-store.service';

const SERVER_BOUND_PANES = serverBoundPaneIds(buildSettingsPageConfig(() => ''));

/** Keeps a page that needs a signed-in server closed without one. */
export const signedInGuard: CanActivateFn = () =>
  inject(ServerStoreService).signedIn() || inject(Router).parseUrl('/login');

/** As `signedInGuard`, for the settings panes of the current server only. */
export const settingsPaneGuard: CanActivateFn = (route) => {
  const pane = route.paramMap.get('pane') ?? '';
  if (!SERVER_BOUND_PANES.has(pane) || inject(ServerStoreService).signedIn()) return true;
  return inject(Router).parseUrl(SETTINGS_PAGE_BASE_PATH);
};
