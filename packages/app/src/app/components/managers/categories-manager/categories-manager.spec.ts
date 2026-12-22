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
import { CategoriesManager } from './categories-manager';

describe('CategoriesManager', () => {
  let fixture: ComponentFixture<CategoriesManager>;
  let manager: CategoriesManager;
  const torrents = signal<never[]>([]);
  let qb: { torrents: Record<string, ReturnType<typeof vi.fn>> };
  let emit: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;
  let confirm: ReturnType<typeof vi.fn>;
  let setInput: ReturnType<typeof vi.fn>;

  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));
  const action = (id: string) => manager.actions().find((a) => a.id === id);
  const select = (...names: string[]) =>
    manager.selected.set(manager.rows().filter((r) => names.includes(r.name)));

  beforeEach(async () => {
    torrents.set([{ hash: 'h1', category: 'iso', auto_tmm: true } as never]);
    qb = {
      torrents: {
        categories: vi.fn().mockResolvedValue({
          video: { name: 'video', savePath: '/v' },
          iso: { name: 'iso', savePath: '/iso' },
        }),
        removeCategories: vi.fn().mockResolvedValue(undefined),
        clearCategory: vi.fn().mockResolvedValue(undefined),
      },
    };
    emit = vi.fn();
    setInput = vi.fn();
    open = vi.fn().mockReturnValue({
      result: Promise.resolve(),
      _contentRef: { componentRef: { setInput } },
    });
    confirm = vi.fn().mockResolvedValue(true);

    TestBed.configureTestingModule({
      imports: [CategoriesManager],
      providers: [
        { provide: QbService, useValue: qb },
        { provide: CommandBusService, useValue: { emit } },
        { provide: NgbModal, useValue: { open } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { danger: vi.fn() } },
        { provide: ContextMenuService, useValue: { openAt: vi.fn() } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
        { provide: TorrentStoreService, useValue: { torrentsArray: torrents } },
        { provide: PlatformService, useValue: { isTouch: signal(false), isPhone: signal(false) } },
        { provide: TranslateService, useFactory: mockTranslateService },
      ],
    });
    fixture = TestBed.createComponent(CategoriesManager);
    manager = fixture.componentInstance;
    fixture.detectChanges(); // runs ngOnInit
    await flush();
  });

  it('lists name, path and usage, sorted by name', () => {
    expect(manager.rows()).toEqual([
      { name: 'iso', savePath: '/iso', usageCount: 1 },
      { name: 'video', savePath: '/v', usageCount: 0 },
    ]);
  });

  it('Edit opens the category editor', async () => {
    select('iso');

    action('edit')!.run!();

    await vi.waitFor(() => expect(qb.torrents['categories']).toHaveBeenCalledTimes(2));
    expect(setInput).toHaveBeenCalledWith('category', { name: 'iso', savePath: '/iso' });
  });

  it('allows Edit for exactly one selection', () => {
    expect(action('edit')!.disabled).toBe(true);
    select('iso', 'video');
    expect(action('edit')!.disabled).toBe(true);
    expect(action('delete')!.disabled).toBe(false);
  });

  it('warns about moving files when deleting a category with automatic management', async () => {
    select('iso');

    action('delete')!.run!();
    await flush();

    expect(confirm.mock.calls[0][6]).toEqual(expect.objectContaining({ variant: 'info' }));
    expect(qb.torrents['removeCategories']).toHaveBeenCalledWith('s1', ['iso']);
    expect(emit).toHaveBeenCalledWith({ type: 'CATEGORY_DELETED', names: ['iso'] });
  });

  it('does not delete when declined', async () => {
    confirm.mockResolvedValue(false);
    select('video');

    await manager.deleteSelected();

    expect(qb.torrents['removeCategories']).not.toHaveBeenCalled();
  });
});
