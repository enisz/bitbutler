import { DestroyRef, Injectable, Signal, computed, inject, signal } from '@angular/core';
import type { AppPlatform } from '@bitbutler/shared';
import { environment } from '../../environments/environment';

export type FormFactor = 'phone' | 'tablet' | 'desktop';

export type Capability =
  | 'nativeMenu'
  | 'startup'
  | 'localFileSystem'
  | 'autoUpdate'
  | 'torrentArchive'
  | 'quit'
  | 'logsFolder'
  | 'osNotifications';

/** The shortest side decides (Android's `sw600dp`), so rotating a device never flips the layout. */
const PHONE_QUERY = '(max-width: 599.98px), (max-height: 599.98px)';
const TOUCH_QUERY = '(pointer: coarse)';

function resolvePlatform(value: unknown): AppPlatform {
  return value === 'desktop' || value === 'mobile' ? value : environment.appPlatform;
}

function capabilitiesFor(platform: AppPlatform): Readonly<Record<Capability, boolean>> {
  const desktop = platform === 'desktop';
  return {
    nativeMenu: desktop,
    startup: desktop,
    localFileSystem: desktop,
    autoUpdate: desktop,
    torrentArchive: desktop,
    quit: true,
    logsFolder: desktop,
    osNotifications: desktop,
  };
}

/** The only place that decides platform, form factor, input type and capabilities. */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly destroyRef = inject(DestroyRef);

  readonly platform: AppPlatform = resolvePlatform(window.bitbutler?.appPlatform);
  readonly capabilities = capabilitiesFor(this.platform);

  readonly isTouch = this.watch(TOUCH_QUERY);
  private readonly isSmallScreen = this.watch(PHONE_QUERY);

  readonly formFactor = computed<FormFactor>(() => {
    if (this.platform === 'desktop') return 'desktop';
    return this.isSmallScreen() ? 'phone' : 'tablet';
  });
  readonly isPhone = computed(() => this.formFactor() === 'phone');

  can(capability: Capability): boolean {
    return this.capabilities[capability];
  }

  private watch(query: string): Signal<boolean> {
    const mql = window.matchMedia?.(query);
    const state = signal(mql?.matches ?? false);
    if (mql) {
      const listener = () => state.set(mql.matches);
      mql.addEventListener('change', listener);
      this.destroyRef.onDestroy(() => mql.removeEventListener('change', listener));
    }
    return state.asReadonly();
  }
}
