import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, NavigationEnd, Router, convertToParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import { CommandBusService } from '../../services/command-bus.service';
import { MainViewService } from '../../services/main-view.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { QbSettingsStateService } from '../qb-settings/qb-settings-state.service';
import { GeneralSettingsFormService } from './general-settings-form.service';
import { ServerSettingsFormService } from './server-settings-form.service';
import { SettingsPage } from './settings-page';
import { buildSettingsPageConfig, serverBoundPaneIds } from './settings-page.config';
import { SETTINGS_PANE_IDS } from './settings.interface';

describe('SettingsPage', () => {
  let child: { paramMap: ReturnType<typeof convertToParamMap> };
  let events: Subject<NavigationEnd>;
  let navigate: ReturnType<typeof vi.fn>;
  let emit: ReturnType<typeof vi.fn>;
  let preferences: ReturnType<typeof vi.fn>;
  let currentServerId: ReturnType<typeof signal<string | null>>;
  let qbState: QbSettingsStateService;
  let signedIn: ReturnType<typeof signal<boolean>>;

  const flush = async () => {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  };

  const goTo = (pane: string | null): void => {
    child.paramMap = convertToParamMap(pane ? { pane } : {});
    const url = pane ? `/pages/settings/${pane}` : '/pages/settings';
    events.next(new NavigationEnd(1, url, url));
  };

  const createPage = (pane: string | null): SettingsPage => {
    goTo(pane);
    return TestBed.runInInjectionContext(() => new SettingsPage());
  };

  beforeEach(() => {
    child = { paramMap: convertToParamMap({}) };
    events = new Subject();
    navigate = vi.fn().mockResolvedValue(true);
    emit = vi.fn();
    preferences = vi.fn().mockResolvedValue({ save_path: '/data' });
    currentServerId = signal<string | null>('s1');
    qbState = new QbSettingsStateService();
    signedIn = signal(true);

    TestBed.configureTestingModule({
      providers: [
        { provide: QbSettingsStateService, useValue: qbState },
        { provide: GeneralSettingsFormService, useValue: {} },
        { provide: ServerSettingsFormService, useValue: {} },
        { provide: Router, useValue: { navigate, events } },
        { provide: ActivatedRoute, useValue: { snapshot: { firstChild: child } } },
        { provide: CommandBusService, useValue: { emit } },
        { provide: QbService, useValue: { app: { preferences } } },
        {
          provide: ServerStoreService,
          useValue: {
            signedIn,
            currentServerId,
            currentServer: signal({ id: 's1', name: 'Home' }),
          },
        },
      ],
    });
  });

  it('config lists exactly the pane ids of the id union', () => {
    const configured = buildSettingsPageConfig(() => 'Home')
      .groups.flatMap((g) => g.entries)
      .filter((e) => e.kind === 'pane')
      .map((e) => e.id);
    expect(configured.sort()).toEqual([...SETTINGS_PANE_IDS].sort());
  });

  it('names the current server in its group label', () => {
    const groups = buildSettingsPageConfig(() => 'Home').groups;
    expect(groups.find((g) => g.labelParams)!.labelParams!()).toEqual({ name: 'Home' });
  });

  it('uses the pane from the route, and none without one', () => {
    expect(createPage('appearance').activePaneId()).toBe('appearance');
    expect(createPage(null).activePaneId()).toBeNull();
  });

  it('follows the pane of the URL while it stays open', () => {
    const page = createPage(null);

    goTo('appearance');
    expect(page.activePaneId()).toBe('appearance');
    goTo(null);
    expect(page.activePaneId()).toBeNull();
  });

  it('rewrites the URL to the menu when the pane is unknown', async () => {
    createPage('nope');
    await flush();

    expect(navigate).toHaveBeenCalledWith(['/pages/settings'], { replaceUrl: true });
  });

  it('closing a pane goes to the menu and back goes to the view that was open', () => {
    const page = createPage('general');

    page.onClosePane();
    expect(navigate).toHaveBeenCalledWith(['/pages/settings']);

    page.onBack();
    expect(navigate).toHaveBeenCalledWith(['/pages/torrent-list']);

    TestBed.inject(MainViewService).last.set('overview');
    page.onBack();
    expect(navigate).toHaveBeenLastCalledWith(['/pages/overview']);
  });

  it('emits the command of an action', () => {
    createPage(null).onAction({ type: 'UI_QUIT' });

    expect(emit).toHaveBeenCalledWith({ type: 'UI_QUIT' });
  });

  it('loads the qBittorrent preferences for the current server', async () => {
    const page = createPage('bandwidth');
    await flush();

    expect(preferences).toHaveBeenCalledWith('s1');
    expect(qbState.preferences()).toEqual({ save_path: '/data' });
    expect(page.preferencesStatus()).toBe('ready');
  });

  it('reports an error, and retries', async () => {
    preferences.mockRejectedValueOnce(new Error('offline'));
    const page = createPage('bandwidth');
    await flush();
    expect(page.preferencesStatus()).toBe('error');

    await page.onRetry();
    expect(page.preferencesStatus()).toBe('ready');
  });

  it('reloads them when the current server changes, ignoring the older answer', async () => {
    let resolveOld!: (value: unknown) => void;
    preferences.mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve)));
    createPage('bandwidth');
    await flush();

    preferences.mockResolvedValueOnce({ save_path: '/new' });
    currentServerId.set('s2');
    await flush();
    resolveOld({ save_path: '/old' });
    await flush();

    expect(qbState.preferences()).toEqual({ save_path: '/new' });
  });

  it.each(['servers', 'tags', 'categories', 'server-log'])(
    'lets the %s pane fill the screen at every width, so its touch bar sits at the bottom',
    (id) => {
      const pane = buildSettingsPageConfig(() => 'x')
        .groups.flatMap((group) => group.entries)
        .find((entry) => entry.kind === 'pane' && entry.id === id);
      expect(pane && 'fillHeight' in pane ? pane.fillHeight : undefined).toBe('always');
    },
  );

  it('gathers the data entries into one backup pane', () => {
    const group = buildSettingsPageConfig(() => 'x').groups.find(
      (g) => g.labelKey === 'pages.settings.nav.group.data',
    );
    expect(group?.entries.map((entry) => `${entry.kind}:${entry.id}`)).toEqual(['pane:backup']);
  });

  it('marks the current server group and the disconnect action as server-bound', () => {
    const config = buildSettingsPageConfig(() => 'x');
    const group = config.groups.find(
      (g) => g.labelKey === 'pages.settings.nav.group.current-server',
    )!;
    expect(group.requiresServer).toBe(true);
    const disconnect = config.groups.flatMap((g) => g.entries).find((e) => e.id === 'disconnect')!;
    expect(disconnect.kind === 'action' && disconnect.requiresServer).toBe(true);
  });

  it('lists the server-bound panes', () => {
    expect([...serverBoundPaneIds(buildSettingsPageConfig(() => ''))].sort()).toEqual(
      [
        'bandwidth',
        'bittorrent',
        'categories',
        'connection',
        'path-mappings',
        'polling',
        'queue-limits',
        'rss',
        'saved-filters',
        'seeding-ratios',
        'server-data',
        'server-log',
        'storage',
        'tags',
      ].sort(),
    );
  });

  it('goes back to the login page when no server is signed in', () => {
    signedIn.set(false);

    createPage('general').onBack();

    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('does not load qBittorrent preferences without a signed-in server', async () => {
    signedIn.set(false);

    createPage(null);
    await flush();

    expect(preferences).not.toHaveBeenCalled();
  });

  it('has an Updates pane in the help group instead of the check action', () => {
    const help = buildSettingsPageConfig(() => '').groups.find(
      (g) => g.labelKey === 'pages.settings.nav.group.help',
    )!;
    expect(help.entries.map((e) => e.id)).toEqual(['about', 'updates', 'open-logs-folder']);
  });
});
