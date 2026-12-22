import { Routes } from '@angular/router';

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
        loadComponent: () => import('./pages/main/main').then((mod) => mod.Main),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./pages/settings/settings-page').then((mod) => mod.SettingsPage),
      },
      { path: 'settings/torrent-list-grid', redirectTo: 'settings/torrent-list' },
      {
        path: 'settings/:pane',
        loadComponent: () =>
          import('./pages/settings/settings-page').then((mod) => mod.SettingsPage),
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
