import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  GuardResult,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { ServerStoreService } from '../services/server-store.service';
import { settingsPaneGuard, signedInGuard } from './server-session.guard';

describe('server session guards', () => {
  const signedIn = signal(false);

  const run = (guard: CanActivateFn, params: Record<string, string> = {}): GuardResult =>
    TestBed.runInInjectionContext(
      () =>
        guard(
          { paramMap: convertToParamMap(params) } as ActivatedRouteSnapshot,
          {} as RouterStateSnapshot,
        ) as GuardResult,
    );
  const runPane = (pane: string) => run(settingsPaneGuard, { pane });
  const serialize = (result: GuardResult) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  beforeEach(() => {
    signedIn.set(false);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ServerStoreService, useValue: { signedIn } }],
    });
  });

  it('lets the torrent list open when signed in', () => {
    signedIn.set(true);
    expect(run(signedInGuard)).toBe(true);
  });

  it('sends the torrent list to the login page without a session', () => {
    expect(serialize(run(signedInGuard))).toBe('/login');
  });

  it.each(['general', 'appearance', 'servers', 'backup', 'about', 'updates'])(
    'opens the app pane %s without a session',
    (pane) => {
      expect(runPane(pane)).toBe(true);
    },
  );

  it.each(['polling', 'bandwidth', 'tags', 'categories', 'path-mappings'])(
    'sends the server pane %s to the settings menu without a session',
    (pane) => {
      expect(serialize(runPane(pane))).toBe('/pages/settings');
    },
  );

  it('opens a server pane when signed in', () => {
    signedIn.set(true);
    expect(runPane('polling')).toBe(true);
  });
});
