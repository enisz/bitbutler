import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { ContextMenuEntry } from '../../../pages/main/grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../../../pages/main/grid/context-menu/grid-context-menu.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { ModalLauncherService } from '../../../services/modal-launcher.service';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { HttpSources } from './http-sources';

describe('HttpSources', () => {
  const URL_A = 'http://a.example/files?x=1&copy=<b>2';
  let fixture: ComponentFixture<HttpSources>;
  let data: {
    webSeeds: ReturnType<typeof signal<{ url: string }[]>>;
    webSeedsEditable: ReturnType<typeof signal<boolean>>;
    webSeedsStatus: ReturnType<typeof signal<'loading' | 'ready' | 'error'>>;
    webSeedsError: ReturnType<typeof signal<string>>;
    fetchWebSeeds: ReturnType<typeof vi.fn>;
    webSeedsChanged: ReturnType<typeof vi.fn>;
    hash: () => string;
  };
  const isTouch = signal(false);
  const setInput = vi.fn();
  const launcher = { open: vi.fn() };
  const confirm = { confirm: vi.fn() };
  const menu = { openAt: vi.fn() };
  const clipboard = { copyToClipboard: vi.fn() };
  const toast = { danger: vi.fn() };
  const torrents = { removeWebSeeds: vi.fn() };

  const all = (id: string) =>
    [...fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)] as HTMLElement[];
  const one = (id: string) => all(id)[0] as HTMLButtonElement | undefined;
  const closesWith = (result: Promise<unknown>) =>
    launcher.open.mockReturnValue({ result, _contentRef: { componentRef: { setInput } } });
  const rightClick = () => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    one('http-source')!.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    isTouch.set(false);
    torrents.removeWebSeeds.mockResolvedValue(undefined);
    data = {
      webSeeds: signal([{ url: URL_A }]),
      webSeedsEditable: signal(true),
      webSeedsStatus: signal<'loading' | 'ready' | 'error'>('ready'),
      webSeedsError: signal(''),
      fetchWebSeeds: vi.fn(),
      webSeedsChanged: vi.fn(),
      hash: () => 'h1',
    };
    TestBed.configureTestingModule({
      imports: [HttpSources, TranslateModule.forRoot()],
      providers: [
        { provide: TorrentDetailsDataService, useValue: data },
        { provide: QbService, useValue: { torrents } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('srv') } },
        { provide: ModalLauncherService, useValue: launcher },
        { provide: ConfirmService, useValue: confirm },
        { provide: ContextMenuService, useValue: menu },
        { provide: GridContextMenuService, useValue: clipboard },
        { provide: ToastService, useValue: toast },
        { provide: PlatformService, useValue: { isTouch } },
      ],
    });
    fixture = TestBed.createComponent(HttpSources);
    fixture.detectChanges();
  });

  it('shows the host and the whole address', () => {
    expect(one('http-source')!.textContent).toContain('a.example');
    expect(one('http-source')!.textContent).toContain(URL_A);
  });

  it('copies the address', () => {
    one('http-source-copy')!.click();
    expect(clipboard.copyToClipboard).toHaveBeenCalledWith(URL_A, expect.any(String));
  });

  it('on an older server only lists and copies, and says why', () => {
    data.webSeedsEditable.set(false);
    fixture.detectChanges();
    expect(one('http-source-copy')).toBeDefined();
    for (const id of ['http-source-edit', 'http-source-remove', 'http-sources-add']) {
      expect(one(id)).toBeUndefined();
    }
    expect(one('http-sources-read-only')).toBeDefined();

    rightClick();
    const { items } = menu.openAt.mock.calls[0][2] as { items: ContextMenuEntry[] };
    expect(items).toHaveLength(1);
  });

  it('explains an empty list and offers to add', () => {
    data.webSeeds.set([]);
    fixture.detectChanges();
    expect(one('http-sources-empty')!.textContent).toContain('http-sources.empty');
    expect(all('http-sources-add')).toHaveLength(1);
  });

  it('shows an error with a retry, and keeps the list it has', () => {
    data.webSeedsStatus.set('error');
    data.webSeedsError.set('no answer');
    fixture.detectChanges();
    expect(one('http-sources-error')!.textContent).toContain('no answer');
    expect(all('http-source')).toHaveLength(1);
    one('http-sources-retry')!.click();
    expect(data.fetchWebSeeds).toHaveBeenCalled();
  });

  it('opens the editor and reads the list again when it saved', async () => {
    closesWith(Promise.resolve());
    await fixture.componentInstance.openEditor(URL_A);
    expect(setInput).toHaveBeenCalledWith('hash', 'h1');
    expect(setInput).toHaveBeenCalledWith('url', URL_A);
    expect(data.webSeedsChanged).toHaveBeenCalled();
  });

  it('does nothing when the editor is dismissed', async () => {
    closesWith(Promise.reject(new Error('dismissed')));
    await fixture.componentInstance.openEditor();
    expect(data.webSeedsChanged).not.toHaveBeenCalled();
  });

  it('removes after a question, which shows the address as text', async () => {
    confirm.confirm.mockResolvedValue(true);
    await fixture.componentInstance.remove(URL_A);
    expect(confirm.confirm.mock.calls[0][1].data.url).toBe(
      'http://a.example/files?x=1&amp;copy=&lt;b&gt;2',
    );
    expect(torrents.removeWebSeeds).toHaveBeenCalledWith('srv', 'h1', [URL_A], {
      suppressErrors: true,
    });
    expect(data.webSeedsChanged).toHaveBeenCalled();
  });

  it('removes nothing without a yes', async () => {
    confirm.confirm.mockResolvedValue(false);
    await fixture.componentInstance.remove(URL_A);
    expect(torrents.removeWebSeeds).not.toHaveBeenCalled();
  });

  it('says when removing failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    confirm.confirm.mockResolvedValue(true);
    torrents.removeWebSeeds.mockRejectedValue(new Error('<b>gone</b>'));
    await fixture.componentInstance.remove(URL_A);
    expect(toast.danger).toHaveBeenCalledWith(
      '&lt;b&gt;gone&lt;/b&gt;',
      expect.stringContaining('remove-failed'),
    );
  });

  it('has copy, edit and remove in the context menu, with a mouse only', () => {
    expect(rightClick().defaultPrevented).toBe(true);
    const { items } = menu.openAt.mock.calls[0][2] as { items: ContextMenuEntry[] };
    expect(items.flatMap((item) => (item.kind === 'item' ? [item.id] : []))).toEqual([
      'http-source.copy',
      'http-source.edit',
      'http-source.remove',
    ]);

    isTouch.set(true);
    expect(rightClick().defaultPrevented).toBe(false);
    expect(menu.openAt).toHaveBeenCalledTimes(1);
  });
});
