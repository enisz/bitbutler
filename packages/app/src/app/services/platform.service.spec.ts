import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Capability, PlatformService } from './platform.service';

const PHONE_QUERY = '(max-width: 599.98px), (max-height: 599.98px)';
const TOUCH_QUERY = '(pointer: coarse)';

class FakeMediaQuery {
  public matches = false;
  private readonly listeners = new Set<() => void>();

  addEventListener(_type: string, listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: () => void): void {
    this.listeners.delete(listener);
  }

  set(matches: boolean): void {
    this.matches = matches;
    this.listeners.forEach((listener) => listener());
  }
}

type TestWindow = { bitbutler: { appPlatform?: string } };

describe('PlatformService', () => {
  const win = window as unknown as TestWindow;
  const queries = new Map<string, FakeMediaQuery>();
  const originalMatchMedia = window.matchMedia;
  const originalPlatform = win.bitbutler.appPlatform;

  const query = (name: string): FakeMediaQuery => {
    if (!queries.has(name)) queries.set(name, new FakeMediaQuery());
    return queries.get(name) as FakeMediaQuery;
  };

  beforeEach(() => {
    queries.clear();
    window.matchMedia = ((q: string) => query(q)) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    win.bitbutler.appPlatform = originalPlatform;
  });

  function create(appPlatform: string | undefined): PlatformService {
    win.bitbutler.appPlatform = appPlatform;
    return TestBed.inject(PlatformService);
  }

  it('desktop platform is always desktop form factor even when narrow', () => {
    query(PHONE_QUERY).matches = true;
    const service = create('desktop');
    expect(service.formFactor()).toBe('desktop');
    expect(service.isPhone()).toBe(false);
  });

  it('mobile platform with shortest side below 600 is phone', () => {
    query(PHONE_QUERY).matches = true;
    const service = create('mobile');
    expect(service.formFactor()).toBe('phone');
    expect(service.isPhone()).toBe(true);
  });

  it('mobile platform with shortest side 600 or more is tablet', () => {
    expect(create('mobile').formFactor()).toBe('tablet');
  });

  it('form factor follows media query changes', () => {
    const service = create('mobile');
    query(PHONE_QUERY).set(true);
    expect(service.formFactor()).toBe('phone');
    query(PHONE_QUERY).set(false);
    expect(service.formFactor()).toBe('tablet');
  });

  it('isTouch follows (pointer: coarse)', () => {
    const service = create('desktop');
    expect(service.isTouch()).toBe(false);
    query(TOUCH_QUERY).set(true);
    expect(service.isTouch()).toBe(true);
  });

  const all: Capability[] = [
    'nativeMenu',
    'startup',
    'localFileSystem',
    'autoUpdate',
    'torrentArchive',
    'quit',
    'logsFolder',
    'osNotifications',
  ];

  it('desktop has every capability', () => {
    const service = create('desktop');
    for (const capability of all) expect(service.can(capability), capability).toBe(true);
  });

  it('mobile lacks every desktop capability but keeps quit', () => {
    const service = create('mobile');
    for (const capability of all) {
      expect(service.can(capability), capability).toBe(capability === 'quit');
    }
  });

  it('unknown appPlatform falls back to the build environment', () => {
    expect(create(undefined).platform).toBe(environment.appPlatform);
  });

  it('works without matchMedia', () => {
    (window as unknown as { matchMedia?: unknown }).matchMedia = undefined;
    const service = create('mobile');
    expect(service.formFactor()).toBe('tablet');
    expect(service.isTouch()).toBe(false);
  });
});
