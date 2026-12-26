import { Routes } from '@angular/router';
import { signedInGuard } from './guards/server-session.guard';
import { SETTINGS_CHILD_ROUTES } from './pages/settings/settings.routes';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((mod) => mod.Login),
  },
  {
    path: 'pages',
    children: [
      {
        path: 'torrent-list',
        canActivate: [signedInGuard],
        loadComponent: () => import('./pages/main/main').then((mod) => mod.Main),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./pages/settings/settings-page').then((mod) => mod.SettingsPage),
        children: SETTINGS_CHILD_ROUTES,
      },
      { path: 'qb-settings', pathMatch: 'full', redirectTo: 'settings/bandwidth' },
      { path: 'qb-settings/:pane', redirectTo: 'settings/:pane' },
    ],
  },
  {
    path: '**',
    redirectTo: '/login',
    pathMatch: 'full',
  },
];
