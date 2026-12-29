import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { faBell, faGear, faPowerOff } from '@fortawesome/free-solid-svg-icons';
import { BackService } from '../../services/back.service';
import { PlatformService } from '../../services/platform.service';
import { FakeResizeObserver } from '../../test-utils/fake-resize-observer';
import { SettingsShell } from './settings-shell';
import { SettingsPageConfig } from './settings-shell.model';

let created = 0;

@Component({
  selector: 'app-test-pane',
  template: 'pane',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestPane {
  constructor() {
    created++;
  }
}

const pane = (id: string, extra: object = {}) => ({
  kind: 'pane' as const,
  id,
  labelKey: `test.pane.${id}`,
  descriptionKey: `test.pane.${id}.description`,
  icon: faGear,
  loadComponent: () => Promise.resolve(TestPane),
  ...extra,
});

const config: SettingsPageConfig = {
  basePath: '/pages/settings',
  titleKey: 'test.title',
  groups: [
    {
      labelKey: 'test.group.one',
      entries: [
        pane('one'),
        pane('two', { requiresPreferences: true }),
        pane('startup', { requires: 'startup' }),
        pane('status-bar', { hideOnPhone: true }),
        pane('list', { fillHeight: true }),
        pane('cards', { fillHeight: 'always' }),
      ],
    },
    {
      labelKey: 'test.group.session',
      entries: [
        {
          kind: 'action' as const,
          id: 'disconnect',
          labelKey: 'test.action.disconnect',
          icon: faBell,
          command: { type: 'UI_DISCONNECT' as const },
        },
        {
          kind: 'action' as const,
          id: 'quit',
          labelKey: 'test.action.quit',
          icon: faPowerOff,
          requires: 'quit' as const,
          danger: true,
          command: { type: 'UI_QUIT' as const },
        },
      ],
    },
  ],
};

describe('SettingsShell', () => {
  let fixture: ComponentFixture<SettingsShell>;
  let restoreResizeObserver: () => void;
  let missing: Set<string>;
  const isPhone = signal(false);

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends HTMLElement>(selector: string) => root().querySelector<T>(selector);
  const queryAll = (selector: string) => Array.from(root().querySelectorAll(selector));
  const hidden = (selector: string) => query(selector)!.classList.contains('d-none');
  const navLabels = () => queryAll('.bb-settings__nav-label').map((n) => n.textContent!.trim());

  // Panes are loaded through plain promises, which whenStable does not wait for.
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };

  const create = async (inputs: Record<string, unknown> = {}) => {
    fixture = TestBed.createComponent(SettingsShell);
    for (const [name, value] of Object.entries({ config, activePaneId: 'one', ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    await settle();
  };

  const resize = async (width: number) => {
    FakeResizeObserver.resizeAll(width);
    await settle();
  };

  beforeEach(() => {
    created = 0;
    missing = new Set();
    isPhone.set(false);
    restoreResizeObserver = FakeResizeObserver.install();
    TestBed.configureTestingModule({
      imports: [SettingsShell],
      providers: [
        provideRouter([]),
        {
          provide: PlatformService,
          useValue: { isPhone, isTouch: signal(false), can: (c: string) => !missing.has(c) },
        },
      ],
    });
  });

  afterEach(() => restoreResizeObserver());

  it('wide shows menu and pane side by side', async () => {
    await create();
    await resize(1200);

    expect(hidden('.bb-settings__sidebar')).toBe(false);
    expect(hidden('.bb-settings__main')).toBe(false);
    expect(query('.bb-settings__pane-back')).toBeNull();
  });

  it('shows the description of a pane only when it has one', async () => {
    await create();
    expect(query('.bb-settings__pane-description')!.textContent).toContain('one.description');

    const pane = { ...config.groups[0].entries[0], descriptionKey: undefined };
    await create({ config: { ...config, groups: [{ ...config.groups[0], entries: [pane] }] } });
    expect(query('.bb-settings__pane-description')).toBeNull();
  });

  it('wide without a selected pane shows the first one', async () => {
    await create({ activePaneId: null });
    await resize(1200);

    expect(query('.bb-settings__pane-title')!.textContent).toContain('test.pane.one');
  });

  it('narrow shows the menu when no pane is selected', async () => {
    await create({ activePaneId: null });
    await resize(600);

    expect(hidden('.bb-settings__sidebar')).toBe(false);
    expect(hidden('.bb-settings__main')).toBe(true);
  });

  it('narrow shows only the pane with a back button', async () => {
    await create();
    await resize(600);

    expect(hidden('.bb-settings__sidebar')).toBe(true);
    expect(hidden('.bb-settings__main')).toBe(false);
    expect(query('.bb-settings__pane-back')).not.toBeNull();
  });

  it('keeps the menu scroll position after a pane is closed', async () => {
    await create({ activePaneId: null });
    await resize(600);
    const nav = query('.bb-settings__nav')!;
    nav.scrollTop = 120;
    nav.dispatchEvent(new Event('scroll'));

    fixture.componentRef.setInput('activePaneId', 'one');
    await settle();
    nav.scrollTop = 0; // what a browser does to a hidden element
    fixture.componentRef.setInput('activePaneId', null);
    await settle();

    expect(nav.scrollTop).toBe(120);
  });

  it('a list pane fills the height on narrow, so its action bar sits at the bottom', async () => {
    await create({ activePaneId: 'list' });
    await resize(600);
    expect(query('.bb-settings__content')!.classList).toContain('bb-settings__content--fill');

    await resize(1200);
    expect(query('.bb-settings__content')!.classList).not.toContain('bb-settings__content--fill');
  });

  it('a pane that always fills does so on a wide window too', async () => {
    await create({ activePaneId: 'cards' });
    await resize(1200);
    expect(query('.bb-settings__content')!.classList).toContain('bb-settings__content--fill');
  });

  it('other panes never fill the height', async () => {
    await create();
    await resize(600);
    expect(query('.bb-settings__content')!.classList).not.toContain('bb-settings__content--fill');
  });

  it('back from a pane on narrow asks to close the pane', async () => {
    await create();
    await resize(600);
    const closed = vi.fn();
    fixture.componentInstance.closePane.subscribe(closed);

    query<HTMLButtonElement>('.bb-settings__pane-back')!.click();

    expect(closed).toHaveBeenCalledOnce();
  });

  it('the back button goes to the menu first, then leaves the page', async () => {
    await create();
    await resize(400);
    const [closePane, back] = [vi.fn(), vi.fn()];
    fixture.componentInstance.closePane.subscribe(closePane);
    fixture.componentInstance.back.subscribe(back);

    TestBed.inject(BackService).back();
    expect(closePane).toHaveBeenCalledOnce();
    expect(back).not.toHaveBeenCalled();

    fixture.componentRef.setInput('activePaneId', null);
    await settle();
    TestBed.inject(BackService).back();
    expect(back).toHaveBeenCalledOnce();

    fixture.destroy();
    expect(TestBed.inject(BackService).back()).toBe(false);
  });

  it('keeps every pane mounted while switching', async () => {
    await create({ preferencesStatus: 'loading' });
    expect(created).toBe(5); // the server pane waits for its preferences

    fixture.componentRef.setInput('activePaneId', 'startup');
    await settle();

    expect(created).toBe(5);
  });

  it('mounts server panes once their preferences are ready', async () => {
    await create({ activePaneId: 'two', preferencesStatus: 'loading' });
    expect(query('app-bb-spinner')).not.toBeNull();

    fixture.componentRef.setInput('preferencesStatus', 'ready');
    await settle();

    expect(created).toBe(6);
  });

  it('offers a retry when the preferences could not be loaded', async () => {
    await create({ activePaneId: 'two', preferencesStatus: 'error', errorKey: 'test.error' });
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);

    query<HTMLButtonElement>('.bb-settings__retry')!.click();

    expect(retry).toHaveBeenCalledOnce();
  });

  it('hides entries without their capability', async () => {
    missing = new Set(['startup', 'quit']);
    await create();

    expect(navLabels()).not.toContain('test.pane.startup');
    expect(navLabels()).not.toContain('test.action.quit');
    expect(navLabels()).toContain('test.action.disconnect');
  });

  it('hides the status bar on phone', async () => {
    isPhone.set(true);
    await create();

    expect(navLabels()).not.toContain('test.pane.status-bar');
  });

  it('an action entry emits its command', async () => {
    await create();
    const action = vi.fn();
    fixture.componentInstance.action.subscribe(action);

    const quit = queryAll('button.bb-settings__nav-item').at(-1) as HTMLButtonElement;
    expect(quit.classList).toContain('bb-settings__nav-item--danger');
    quit.click();

    expect(action).toHaveBeenCalledWith({ type: 'UI_QUIT' });
  });

  it('the pane header shows only the title, plus back when narrow', async () => {
    await create();

    expect(query('.bb-settings__header')!.textContent!.trim()).toBe('test.pane.one');
    expect(queryAll('.bb-settings__header button')).toHaveLength(0);
  });

  // The menu groups the server's panes under its name, so a pane does not repeat where it stores.
  it('does not say where the pane values are stored', async () => {
    await create();
    expect(query('.bb-settings__storage')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('pages.settings.storage');
  });

  // Only the grid columns and the status bar layout restore their defaults, inside their own pane.
  it('has no Restore defaults button at the bottom of a pane', async () => {
    await create();
    expect(fixture.nativeElement.textContent).not.toContain('restore-defaults');
  });

  it('renders no footer', async () => {
    await create();

    expect(query('footer')).toBeNull();
    expect(query('.bb-settings__save')).toBeNull();
  });

  describe('without a signed-in server', () => {
    const serverConfig: SettingsPageConfig = {
      basePath: '/pages/settings',
      titleKey: 'test.title',
      groups: [
        {
          labelKey: 'test.group.app',
          entries: [
            pane('general'),
            {
              kind: 'action' as const,
              id: 'disconnect',
              labelKey: 'test.action.disconnect',
              icon: faBell,
              requiresServer: true,
              command: { type: 'UI_DISCONNECT' as const },
            },
          ],
        },
        { labelKey: 'test.group.server', requiresServer: true, entries: [pane('polling')] },
      ],
    };
    const ids = () => fixture.componentInstance.groups().flatMap((g) => g.entries.map((e) => e.id));

    it('hides server-bound groups and actions', async () => {
      await create({ config: serverConfig, activePaneId: null, signedIn: false });

      expect(ids()).toEqual(['general']);
    });

    it('hides them when the session ends while open', async () => {
      await create({ config: serverConfig, activePaneId: 'polling', signedIn: true });
      expect(ids()).toEqual(['general', 'disconnect', 'polling']);

      fixture.componentRef.setInput('signedIn', false);
      fixture.detectChanges();

      expect(fixture.componentInstance.panes().map((p) => p.id)).toEqual(['general']);
      expect(fixture.componentInstance.activePane()?.id).not.toBe('polling');
    });
  });
});
