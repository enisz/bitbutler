import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

/**
 * Whether this settings pane is the one on the screen. Every pane stays mounted, so one that
 * follows something has to know. Call it in an injection context.
 */
export function injectPaneOnScreen(paneId: string): Signal<boolean> {
  const router = inject(Router);
  const url = new RegExp(`/settings/${paneId}(?:[?#]|$)`);

  return toSignal(
    router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => url.test(router.url)),
    ),
    { initialValue: false },
  );
}
