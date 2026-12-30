import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService } from '@ngx-translate/core';
import { CommandBusService } from '../../../services/command-bus.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { mockTranslateService } from '../../../test-utils/translate.mock';
import { TagsManager } from './tags-manager';

describe('TagsManager', () => {
  let fixture: ComponentFixture<TagsManager>;
  let manager: TagsManager;
  const isTouch = signal(false);
  const torrents = signal<never[]>([]);
  let qb: { torrents: Record<string, ReturnType<typeof vi.fn>> };
  let emit: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;
  let confirm: ReturnType<typeof vi.fn>;
  let danger: ReturnType<typeof vi.fn>;

  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));
  const selectionAction = (id: string) => manager.selectionActions().find((a) => a.id === id);
  const el = (): HTMLElement => fixture.nativeElement;
  const testId = (id: string) => el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`);
  const entryIds = (names: string[]) =>
    manager
      .menuEntries(manager.rows().filter((r) => names.includes(r.name)))
      .map((e) => (e.kind === 'item' ? e.id : e.kind));
  const select = (...names: string[]) =>
    manager.selected.set(manager.rows().filter((r) => names.includes(r.name)));

  const create = async () => {
    fixture = TestBed.createComponent(TagsManager);
    manager = fixture.componentInstance;
    fixture.detectChanges(); // runs ngOnInit
    await flush();
  };

  beforeEach(() => {
    isTouch.set(false);
    torrents.set([
      { hash: 'h1', tags: 'linux, big' } as never,
      { hash: 'h2', tags: 'linux' } as never,
    ]);
    qb = {
      torrents: {
        tags: vi.fn().mockResolvedValue(['linux', 'big', 'unused']),
        deleteTags: vi.fn().mockResolvedValue(undefined),
        removeTags: vi.fn().mockResolvedValue(undefined),
      },
    };
    emit = vi.fn();
    open = vi.fn().mockReturnValue({ result: Promise.resolve() });
    confirm = vi.fn().mockResolvedValue(true);
    danger = vi.fn();

    TestBed.configureTestingModule({
      imports: [TagsManager],
      providers: [
        { provide: QbService, useValue: qb },
        { provide: CommandBusService, useValue: { emit } },
        { provide: NgbModal, useValue: { open } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { danger } },
        { provide: ContextMenuService, useValue: { openAt: vi.fn() } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
        { provide: TorrentStoreService, useValue: { torrentsArray: torrents } },
        { provide: PlatformService, useValue: { isTouch, isPhone: signal(false) } },
        { provide: TranslateService, useFactory: mockTranslateService },
      ],
    });
  });

  it('lists tags with usage, sorted by name', async () => {
    await create();

    expect(manager.rows()).toEqual([
      { name: 'big', usageCount: 1 },
      { name: 'linux', usageCount: 2 },
      { name: 'unused', usageCount: 0 },
    ]);
  });

  it('reports a failed load', async () => {
    qb.torrents['tags'].mockRejectedValue(new Error('offline'));

    await create();

    expect(danger).toHaveBeenCalled();
  });

  it('New opens the tag editor and reloads', async () => {
    await create();

    testId('manager-new')[0].click();

    await vi.waitFor(() => expect(qb.torrents['tags']).toHaveBeenCalledTimes(2));
    expect(open).toHaveBeenCalled();
  });

  it('Delete asks for confirmation and emits the delete', async () => {
    await create();
    select('big', 'unused');

    void manager.deleteSelected();
    await vi.waitFor(() => expect(emit).toHaveBeenCalled());

    expect(confirm).toHaveBeenCalled();
    expect(qb.torrents['deleteTags']).toHaveBeenCalledWith('s1', ['big', 'unused']);
    expect(emit).toHaveBeenCalledWith({ type: 'TAG_DELETED', names: ['big', 'unused'] });
    expect(manager.rows().map((r) => r.name)).toEqual(['linux']);
  });

  it('a tap on a tag selects it, as tags have nothing to edit', async () => {
    await create();

    manager.onEdit(manager.rows()[0]);

    expect(manager.selected().map((r) => r.name)).toEqual(['big']);
  });

  it('lets a touch device remove the selected tags from torrents', async () => {
    isTouch.set(true);
    await create();
    select('linux');

    selectionAction('remove-from-torrents')!.run!();
    await flush();

    expect(qb.torrents['removeTags']).toHaveBeenCalledWith('s1', ['h1', 'h2'], ['linux']);
    expect(emit).toHaveBeenCalledWith({ type: 'TAG_CLEARED', names: ['linux'] });
  });

  it('shows each row with its usage as text and a ⋯, with no badge and no bottom bar', async () => {
    await create();
    fixture.detectChanges();

    expect(testId('manager-row-menu').length).toBe(3);
    expect(el().querySelector('.badge')).toBeNull();
    expect(el().querySelector('app-bb-action-bar')).toBeNull();
  });

  it('offers removing from torrents and deleting in the menu, as a tag has nothing to edit', async () => {
    await create();

    expect(entryIds(['linux'])).toEqual(['colors', 'remove-from-torrents', 'delete']);
  });

  it('shows Delete with the count next to New on a desktop selection', async () => {
    await create();
    fixture.detectChanges();
    expect(testId('manager-delete-selected').length).toBe(0);

    select('big', 'unused');
    fixture.detectChanges();

    expect(testId('manager-delete-selected')[0].textContent).toContain('(2)');
    expect(el().querySelector('.bb-manager-selection')).toBeNull();
  });

  it('floats the selection actions at the bottom on touch', async () => {
    isTouch.set(true);
    await create();
    select('linux');
    fixture.detectChanges();

    expect(el().querySelector('.bb-manager-selection app-bb-action-bar')).not.toBeNull();
    expect(testId('manager-delete-selected').length).toBe(0);
    expect(manager.selectionActions().map((a) => a.id)).toEqual([
      'cancel',
      'remove-from-torrents',
      'delete',
    ]);
    // "Clear" reads as "Delete" in Hungarian, so removing from torrents has a label of its own.
    expect(selectionAction('remove-from-torrents')!.labelKey).toBe(
      'components.manager-list.remove',
    );
    selectionAction('cancel')!.run!();
    expect(manager.selected()).toEqual([]);
  });

  it('leaves removing from torrents out of a touch selection of unused tags', async () => {
    isTouch.set(true);
    await create();
    select('unused');

    expect(selectionAction('remove-from-torrents')).toBeUndefined();
  });

  it('opens the sheet from ⋯ on touch and a menu under the button with a mouse', async () => {
    await create();
    fixture.detectChanges();
    const openAt = TestBed.inject(ContextMenuService).openAt as ReturnType<typeof vi.fn>;

    testId('manager-row-menu')[1].click();
    expect(openAt).toHaveBeenCalled();
    expect(manager.sheetOpen()).toBe(false);

    isTouch.set(true);
    fixture.detectChanges();
    testId('manager-row-menu')[1].click();
    expect(manager.sheetOpen()).toBe(true);
    expect(manager.sheetEntries().length).toBe(3);
  });
});
