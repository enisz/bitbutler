import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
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
  let emit: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;
  let confirm: ReturnType<typeof vi.fn>;
  let openMenu: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let pickAndImport: ReturnType<typeof vi.fn>;
  let info: ReturnType<typeof vi.fn>;
  let refresh: ReturnType<typeof vi.fn>;

  const action = (id: string) => manager.actions().find((a) => a.id === id);
  const actionIds = () => manager.actions().map((a) => a.id);
  const select = (...ids: string[]) =>
    manager.selected.set(manager.sorted().filter((s) => ids.includes(s.id)));
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  beforeEach(() => {
    servers.set([server('2', 'zeta'), server('1', 'alpha')]);
    currentServerId.set(null);
    isPhone.set(false);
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
          useValue: { servers, currentServerId, loading: signal(false), select: vi.fn(), refresh },
        },
        { provide: PlatformService, useValue: { isPhone, isTouch: signal(false) } },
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

  it('New opens the server editor and announces the new server', async () => {
    action('new')!.run!();
    await flush();

    expect(open).toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith({ type: 'SERVER_ADDED', id: 'new-id' });
  });

  it('Connect emits UI_SERVER_SWITCH', () => {
    select('2');

    action('connect')!.run!();

    expect(emit).toHaveBeenCalledWith({ type: 'UI_SERVER_SWITCH', id: '2' });
  });

  it('Delete asks for confirmation', async () => {
    select('1', '2');

    action('delete')!.run!();
    await flush();

    expect(confirm).toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith({ type: 'SERVER_DELETED', ids: ['1', '2'] });
  });

  it('never edits or deletes the server in use', async () => {
    currentServerId.set('1');
    select('1');

    expect(action('edit')!.disabled).toBe(true);
    expect(action('delete')!.disabled).toBe(true);
    expect(action('connect')!.disabled).toBe(true);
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

  it('offers no Connect on the login page, where no server is in use', () => {
    currentServerId.set('1');
    fixture.componentRef.setInput('hideConnect', true);
    select('1');

    expect(actionIds()).not.toContain('connect');
    expect(action('delete')!.disabled).toBeFalsy();
  });

  it('phone shows New and Import without selection', () => {
    isPhone.set(true);

    expect(actionIds()).toEqual(['new', 'import']);

    select('2');
    expect(actionIds()).toEqual(['edit', 'connect', 'default', 'delete']);
  });

  it('lets a touch device mark a server as the default', async () => {
    isPhone.set(true);
    select('2');

    action('default')!.run!();
    await flush();

    expect(update).toHaveBeenCalledWith('2', { auto_login: true });
    expect(emit).toHaveBeenCalledWith({ type: 'SERVER_UPDATED', id: '2' });
  });

  it('imports only servers', () => {
    action('import')!.run!();

    expect(pickAndImport).toHaveBeenCalledWith(true);
  });

  it('opens a context menu for the selection', () => {
    select('2');

    manager.onContextMenu({
      items: manager.selected(),
      event: new MouseEvent('contextmenu', { clientX: 1, clientY: 2 }),
    });

    const [x, y, menu] = openMenu.mock.calls[0];
    expect([x, y]).toEqual([1, 2]);
    expect(menu.items.map((i: { id?: string }) => i.id).filter(Boolean)).toEqual([
      'connect',
      'toggle-default',
      'edit',
      'delete',
    ]);
  });
});
