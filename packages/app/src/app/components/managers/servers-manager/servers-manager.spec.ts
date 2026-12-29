import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService } from '@ngx-translate/core';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfigurationService } from '../../../services/configuration.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { CredentialPromptService } from '../../../services/credential-prompt.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ServerService } from '../../../services/server.service';
import { ToastService } from '../../../services/toast.service';
import { mockTranslateService } from '../../../test-utils/translate.mock';
import { ServersManager } from './servers-manager';

const server = (id: string, name: string, patch: object = {}) =>
  ({ id, name, host: `${name}.local`, port: 8080, protocol: 'http', ...patch }) as never;

describe('ServersManager', () => {
  let fixture: ComponentFixture<ServersManager>;
  let manager: ServersManager;
  const servers = signal<never[]>([]);
  const currentServerId = signal<string | null>(null);
  const isPhone = signal(false);
  const isTouch = signal(false);
  const signedIn = signal(true);
  let emit: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;
  let confirm: ReturnType<typeof vi.fn>;
  let openMenu: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let pickAndImport: ReturnType<typeof vi.fn>;
  let info: ReturnType<typeof vi.fn>;
  let refresh: ReturnType<typeof vi.fn>;

  const root = () => fixture.nativeElement as HTMLElement;
  const card = (id: string) =>
    root().querySelector(`[data-testid="server-card"][data-server-id="${id}"]`) as HTMLElement;
  const outer = (id: string) => card(id).closest('.bb-manager-card') as HTMLElement;
  const inCard = (id: string, testId: string) =>
    card(id).querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement | null;
  const render = () => fixture.detectChanges();
  const menuIds = (items: object[]) => items.map((i) => (i as { id?: string }).id).filter(Boolean);
  const select = (...ids: string[]) =>
    manager.selected.set(manager.sorted().filter((s) => ids.includes(s.id)));
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  beforeEach(() => {
    servers.set([server('2', 'zeta'), server('1', 'alpha')]);
    currentServerId.set(null);
    isPhone.set(false);
    isTouch.set(false);
    signedIn.set(true);
    emit = vi.fn();
    open = vi.fn().mockReturnValue({
      result: Promise.resolve('new-id'),
      componentInstance: {},
      setInput: vi.fn(),
    });
    confirm = vi.fn().mockResolvedValue(true);
    openMenu = vi.fn();
    update = vi.fn().mockResolvedValue(true);
    pickAndImport = vi.fn();
    info = vi.fn();
    refresh = vi.fn().mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      imports: [ServersManager],
      providers: [
        {
          provide: ServerStoreService,
          useValue: {
            servers,
            signedIn,
            currentServerId,
            loading: signal(false),
            select: vi.fn(),
            refresh,
          },
        },
        { provide: PlatformService, useValue: { isPhone, isTouch } },
        { provide: TranslateService, useFactory: mockTranslateService },
        { provide: NgbModal, useValue: { open } },
        { provide: CommandBusService, useValue: { emit } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ConfigurationService, useValue: { pickAndImport } },
        { provide: ContextMenuService, useValue: { openAt: openMenu } },
        { provide: ServerService, useValue: { update } },
        { provide: QbService, useValue: { auth: { hasCookie: () => Promise.resolve(true) } } },
        { provide: CredentialPromptService, useValue: {} },
        { provide: ToastService, useValue: { danger: vi.fn(), info } },
      ],
    });
    fixture = TestBed.createComponent(ServersManager);
    manager = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the server list when it opens', () => {
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('lists name and URL sorted by name', () => {
    expect(manager.sorted().map((s) => [s.name, manager.url(s)])).toEqual([
      ['alpha', 'http://alpha.local:8080'],
      ['zeta', 'http://zeta.local:8080'],
    ]);
  });

  it('shows a card per server with the star only on the default server', () => {
    servers.set([server('2', 'zeta', { auto_login: true }), server('1', 'alpha')]);
    render();

    expect(card('1').textContent).toContain('alpha');
    expect(card('1').textContent).toContain('http://alpha.local:8080');
    expect(card('2').querySelector('.bb-server-card__star')).not.toBeNull();
    expect(card('1').querySelector('.bb-server-card__star')).toBeNull();
    expect(root().querySelector('.badge')).toBeNull();
  });

  it("the default server's star explains itself in a tooltip, not the browser's title", () => {
    servers.set([server('2', 'zeta', { auto_login: true }), server('1', 'alpha')]);
    render();
    const star = fixture.debugElement.query(By.css('.bb-server-card__star'));
    expect((star.nativeElement as HTMLElement).hasAttribute('title')).toBe(false);
    expect(star.injector.get(NgbTooltip, null)).not.toBeNull();
  });

  it('New server and Import sit next to the search', async () => {
    const toolbar = root().querySelector('.bb-manager-toolbar')!;
    const importButton = toolbar.querySelector('[data-testid="server-import"]') as HTMLElement;
    const newButton = toolbar.querySelector('[data-testid="server-new"]') as HTMLElement;

    importButton.click();
    expect(pickAndImport).toHaveBeenCalledWith(true);
    newButton.click();
    // The editor is loaded on the first click.
    await vi.waitFor(() =>
      expect(emit).toHaveBeenCalledWith({ type: 'SERVER_ADDED', id: 'new-id' }),
    );
    expect(open).toHaveBeenCalled();
  });

  it('Connect on a card emits UI_SERVER_SWITCH without selecting the card', () => {
    inCard('2', 'server-connect')!.click();
    render();

    expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: '2' });
    expect(manager.selected()).toEqual([]);
    expect(open).not.toHaveBeenCalled();
  });

  it('the server in use shows Csatlakozva instead of Connect, and its menu has no Edit or Delete', () => {
    currentServerId.set('1');
    render();

    expect(inCard('1', 'server-connect')).toBeNull();
    expect(inCard('1', 'server-connected')).not.toBeNull();
    expect(card('1').querySelector('.bb-orb--active')).not.toBeNull();
    expect(menuIds(manager.menuEntries([manager.sorted()[0]]))).toEqual(['toggle-default']);
  });

  it('on the login page a card has no Connect and its menu still has Edit and Delete', () => {
    currentServerId.set('1');
    fixture.componentRef.setInput('hideConnect', true);
    render();

    expect(inCard('1', 'server-connect')).toBeNull();
    expect(inCard('1', 'server-connected')).toBeNull();
    expect(card('1').querySelector('.bb-orb--active')).toBeNull();
    expect(menuIds(manager.menuEntries([manager.sorted()[0]]))).toEqual(['edit', 'delete']);
  });

  it('with a mouse the ⋯ opens the context menu for that server only', () => {
    select('1');
    render();
    inCard('2', 'server-menu')!.click();
    render();

    const [, , menu] = openMenu.mock.calls[0];
    expect(menuIds(menu.items)).toEqual(['connect', 'toggle-default', 'edit', 'delete']);
    expect(manager.selected().map((s) => s.id)).toEqual(['1']);
  });

  it('on touch the ⋯ opens the menu sheet titled with the server, with Connect for a server not in use', () => {
    isTouch.set(true);
    render();
    inCard('2', 'server-menu')!.click();
    render();

    expect(openMenu).not.toHaveBeenCalled();
    expect(root().querySelector('.bb-sheet__title')?.textContent).toContain('zeta');
    expect(root().querySelector('.bb-menu-sheet__subtitle')?.textContent).toContain(
      'http://zeta.local:8080',
    );
    expect(root().querySelector('[data-testid="more-entry-connect"]')).not.toBeNull();
    expect(manager.selected()).toEqual([]);
  });

  it('in touch selection mode the card buttons are hidden and the bar deletes the selection', async () => {
    isTouch.set(true);
    select('1', '2');
    render();

    expect(inCard('1', 'server-connect')).toBeNull();
    expect(inCard('1', 'server-menu')).toBeNull();
    outer('1').click();
    render();
    expect(manager.selected().map((s) => s.id)).toEqual(['2']);

    expect(root().querySelector('[data-testid="server-delete-selected"]')).toBeNull();
    const bar = root().querySelector('.bb-server-selection app-bb-action-bar')!;
    (bar.querySelector('[data-action-id="delete"]') as HTMLElement).click();
    await flush();
    expect(confirm).toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith({ type: 'SERVER_DELETED', ids: ['2'] });

    (bar.querySelector('[data-action-id="cancel"]') as HTMLElement).click();
    render();
    expect(manager.selected()).toEqual([]);
    expect(root().querySelector('.bb-server-selection')).toBeNull();
  });

  it('on touch the bar cannot delete when only the server in use is selected', () => {
    isTouch.set(true);
    currentServerId.set('1');
    select('1');
    render();
    const del = root().querySelector<HTMLButtonElement>(
      '.bb-server-selection [data-action-id="delete"]',
    )!;
    expect(del.disabled).toBe(true);
  });

  it('with a mouse a Delete (N) button joins the tools while servers are selected', async () => {
    render();
    expect(root().querySelector('[data-testid="server-delete-selected"]')).toBeNull();
    expect(root().querySelector('.bb-server-selection')).toBeNull();

    select('1', '2');
    render();
    const del = root().querySelector<HTMLButtonElement>('[data-testid="server-delete-selected"]')!;
    expect(del.textContent).toContain('(2)');
    expect(root().querySelector('.bb-server-selection')).toBeNull();
    del.click();
    await flush();
    expect(emit).toHaveBeenCalledWith({ type: 'SERVER_DELETED', ids: ['1', '2'] });
  });

  it('with a mouse Delete (N) counts only the servers it can delete', () => {
    currentServerId.set('1');
    select('1', '2');
    render();
    const del = root().querySelector<HTMLButtonElement>('[data-testid="server-delete-selected"]')!;
    expect(del.textContent).toContain('(1)');
  });

  it('with a mouse Delete (N) is disabled when only the server in use is selected', () => {
    currentServerId.set('1');
    select('1');
    render();
    const del = root().querySelector<HTMLButtonElement>('[data-testid="server-delete-selected"]')!;
    expect(del.disabled).toBe(true);
  });

  it('never edits or deletes the server in use', async () => {
    currentServerId.set('1');
    select('1');

    manager.onEdit(manager.sorted()[0]);
    await manager.deleteSelected();
    await flush();

    expect(open).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('says why the server in use cannot be edited when it is tapped', () => {
    currentServerId.set('1');
    manager.onEdit(manager.sorted().find((s) => s.id === '1')!);

    expect(info).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });

  it('opens a context menu for the selection', () => {
    select('2');

    manager.onContextMenu({
      items: manager.selected(),
      event: new MouseEvent('contextmenu', { clientX: 1, clientY: 2 }),
    });

    const [x, y, menu] = openMenu.mock.calls[0];
    expect([x, y]).toEqual([1, 2]);
    expect(menuIds(menu.items)).toEqual(['connect', 'toggle-default', 'edit', 'delete']);
  });

  it('a long press on a card button does not select the card', () => {
    vi.useFakeTimers();
    isTouch.set(true);
    render();
    const connectButton = inCard('2', 'server-connect')!;
    connectButton.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 5, clientY: 5 }),
    );
    vi.advanceTimersByTime(800);
    expect(manager.selected()).toEqual([]);
    vi.useRealTimers();
  });

  it('a double click on Connect switches only once', () => {
    const connectButton = inCard('2', 'server-connect')!;
    connectButton.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    connectButton.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('the menu of the server in use does not end with a divider', () => {
    currentServerId.set('1');
    const entries = manager.menuEntries([manager.sorted()[0]]);
    expect(entries.at(-1)?.kind).not.toBe('divider');
  });

  it('offers no connect and no in-use server without a signed-in server', () => {
    currentServerId.set('1');
    signedIn.set(false);
    render();

    expect(inCard('1', 'server-connect')).toBeNull();
    expect(inCard('2', 'server-connect')).toBeNull();
    expect(inCard('1', 'server-connected')).toBeNull();
    expect(menuIds(manager.menuEntries([manager.sorted()[0]]))).toEqual([
      'toggle-default',
      'edit',
      'delete',
    ]);
  });
});
