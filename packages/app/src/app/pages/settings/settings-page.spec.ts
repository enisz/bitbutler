import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, NavigationEnd, Router, convertToParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfirmService } from '../../services/confirm.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { QbSettingsStateService } from '../qb-settings/qb-settings-state.service';
import { SettingsPaneDef } from '../settings-shell/settings-shell.model';
import { GeneralSettingsFormService } from './general-settings-form.service';
import { ServerSettingsFormService } from './server-settings-form.service';
import { SettingsPage } from './settings-page';
import { buildSettingsPageConfig } from './settings-page.config';
import { SettingsStateService } from './settings-state.service';
import { SETTINGS_PANE_IDS } from './settings.interface';

describe('SettingsPage', () => {
  let child: { paramMap: ReturnType<typeof convertToParamMap> };
  let events: Subject<NavigationEnd>;
  let navigate: ReturnType<typeof vi.fn>;
  let confirm: ReturnType<typeof vi.fn>;
  let emit: ReturnType<typeof vi.fn>;
  let preferences: ReturnType<typeof vi.fn>;
  let currentServerId: ReturnType<typeof signal<string | null>>;
  let state: SettingsStateService;
  let qbState: QbSettingsStateService;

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
    confirm = vi.fn().mockResolvedValue(true);
    emit = vi.fn();
    preferences = vi.fn().mockResolvedValue({ save_path: '/data' });
    currentServerId = signal<string | null>('s1');
    state = new SettingsStateService();
    qbState = new QbSettingsStateService();

    TestBed.configureTestingModule({
      providers: [
        { provide: SettingsStateService, useValue: state },
        { provide: QbSettingsStateService, useValue: qbState },
        { provide: GeneralSettingsFormService, useValue: {} },
        { provide: ServerSettingsFormService, useValue: {} },
        { provide: Router, useValue: { navigate, events } },
        { provide: ActivatedRoute, useValue: { snapshot: { firstChild: child } } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: CommandBusService, useValue: { emit } },
        { provide: QbService, useValue: { app: { preferences } } },
        {
          provide: ServerStoreService,
          useValue: { currentServerId, currentServer: signal({ id: 's1', name: 'Home' }) },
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

  it('offers restore defaults on every application pane only', () => {
    const panes = buildSettingsPageConfig(() => 'Home')
      .groups.flatMap((g) => g.entries)
      .filter((e): e is SettingsPaneDef => e.kind === 'pane');

    for (const pane of panes) {
      const hasNothingToRestore =
        pane.requiresPreferences || pane.storage === 'none' || pane.id === 'servers';
      expect(!!pane.hasDefaults).toBe(!hasNothingToRestore);
    }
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

  it('closing a pane goes to the menu and back goes to the torrent list', () => {
    const page = createPage('general');

    page.onClosePane();
    expect(navigate).toHaveBeenCalledWith(['/pages/settings']);

    page.onBack();
    expect(navigate).toHaveBeenCalledWith(['/pages/torrent-list']);
  });

  it('emits the command of an action', () => {
    createPage(null).onAction({ type: 'UI_QUIT' });

    expect(emit).toHaveBeenCalledWith({ type: 'UI_QUIT' });
  });

  it('restore defaults asks for confirmation then restores', async () => {
    const restore = vi.spyOn(state, 'restorePaneDefaults');
    const page = createPage('general');

    confirm.mockResolvedValueOnce(false);
    await page.onRestoreDefaults('general');
    expect(restore).not.toHaveBeenCalled();

    await page.onRestoreDefaults('general');
    expect(restore).toHaveBeenCalledWith('general');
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
});
