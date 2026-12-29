import { Routes } from '@angular/router';
import { signedInGuard } from './guards/server-session.guard';
import { MAIN_VIEWS } from './pages/main/main-view';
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
        path: 'settings',
        loadComponent: () =>
          import('./pages/settings/settings-page').then((mod) => mod.SettingsPage),
        children: SETTINGS_CHILD_ROUTES,
      },
      { path: 'qb-settings', pathMatch: 'full', redirectTo: 'settings/bandwidth' },
      { path: 'qb-settings/:pane', redirectTo: 'settings/:pane' },
      {
        // One route for the views of the main page: switching keeps the page, and its polling.
        path: ':view',
        canMatch: [(_route, segments) => MAIN_VIEWS.includes(segments[0].path)],
        canActivate: [signedInGuard],
        loadComponent: () => import('./pages/main/main').then((mod) => mod.Main),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '/login',
    pathMatch: 'full',
  },
];
