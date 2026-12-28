import { Clipboard } from '@angular/cdk/clipboard';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { QbLogEntry, QbLogMessageType } from '../../../models/qbittorrent.model';
import { PlatformService } from '../../../services/platform.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { ServerLog } from './server-log';
import { ServerLogCards } from './server-log-cards/server-log-cards';
import { ServerLogDataService, ServerLogStatus } from './server-log-data.service';
import { ServerLogGrid } from './server-log-grid/server-log-grid';

@Component({ selector: 'app-server-log-grid', template: '' })
class GridStub {
  readonly entries = input<QbLogEntry[]>([]);
  readonly copyMessage = output<string>();
}

@Component({ selector: 'app-server-log-cards', template: '' })
class CardsStub {
  readonly entries = input<QbLogEntry[]>([]);
  readonly copyMessage = output<string>();
}

const ENTRIES: QbLogEntry[] = [
  { id: 2, message: 'WebAPI login failed', timestamp: 2, type: QbLogMessageType.Warning },
  { id: 1, message: 'RSS updated', timestamp: 1, type: QbLogMessageType.Normal },
];

describe('ServerLog', () => {
  let fixture: ComponentFixture<ServerLog>;
  const events = new Subject<unknown>();
  const router = { url: '/pages/settings/server-log', events };
  const isPhone = signal(false);
  const serverId = signal<string | null>('a');
  const signedIn = signal(true);
  const status = signal<ServerLogStatus>('ready');
  const entries = signal<QbLogEntry[]>(ENTRIES);
  const refreshing = signal(false);
  const data = {
    entries,
    status,
    refreshing,
    start: vi.fn(),
    stop: vi.fn(),
    retry: vi.fn(),
    refresh: vi.fn(),
  };
  const clipboard = { copy: vi.fn() };
  const toast = { copied: vi.fn(), showText: vi.fn() };

  const el = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
  const navigate = (url: string) => {
    router.url = url;
    events.next(new NavigationEnd(1, url, url));
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    router.url = '/pages/settings/server-log';
    isPhone.set(false);
    serverId.set('a');
    signedIn.set(true);
    status.set('ready');
    refreshing.set(false);
    entries.set(ENTRIES);
    TestBed.configureTestingModule({
      imports: [ServerLog],
      providers: [
        provideTranslateService(),
        { provide: Router, useValue: router },
        { provide: PlatformService, useValue: { isPhone } },
        { provide: ServerStoreService, useValue: { signedIn, currentServerId: serverId } },
        { provide: Clipboard, useValue: clipboard },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.overrideComponent(ServerLog, {
      remove: { imports: [ServerLogGrid, ServerLogCards], providers: [ServerLogDataService] },
      add: {
        imports: [GridStub, CardsStub],
        providers: [{ provide: ServerLogDataService, useValue: data }],
      },
    });
    fixture = TestBed.createComponent(ServerLog);
    fixture.detectChanges();
  });

  it('follows the log only while the pane is on screen', () => {
    expect(data.start).toHaveBeenCalledExactlyOnceWith('a');
    navigate('/pages/settings/tags');
    expect(data.stop).toHaveBeenCalledOnce();
    navigate('/pages/settings/server-log');
    expect(data.start).toHaveBeenCalledTimes(2);
  });

  it('follows the current server, and none without a session', () => {
    serverId.set('b');
    fixture.detectChanges();
    expect(data.start).toHaveBeenLastCalledWith('b');
    signedIn.set(false);
    fixture.detectChanges();
    expect(data.stop).toHaveBeenCalled();
  });

  it('shows cards on a phone and the grid elsewhere', () => {
    expect(el('app-server-log-grid')).toBeTruthy();
    isPhone.set(true);
    fixture.detectChanges();
    expect(el('app-server-log-grid')).toBeNull();
    expect(el('app-server-log-cards')).toBeTruthy();
  });

  it('filters by level and by text', () => {
    const shown = () => fixture.componentInstance.visible().map((entry) => entry.id);
    const warning = el('[data-testid=log-level-warning]');
    expect(warning.getAttribute('aria-pressed')).toBe('true');
    warning.click();
    fixture.detectChanges();
    expect(warning.getAttribute('aria-pressed')).toBe('false');
    expect(shown()).toEqual([1]);
    warning.click();

    const search = el('[data-testid=log-search]') as HTMLInputElement;
    search.value = 'webapi';
    search.dispatchEvent(new Event('input'));
    expect(shown()).toEqual([2]);
  });

  it('tells an empty log from one without a match', () => {
    fixture.componentInstance.searchText.set('nothing like this');
    fixture.detectChanges();
    // The grid has its own message, and keeps its column filters.
    expect(el('app-server-log-grid')).toBeTruthy();
    expect(el('[data-testid=log-empty]')).toBeNull();
    isPhone.set(true);
    fixture.detectChanges();
    expect(el('[data-testid=log-empty]').textContent).toContain('no-matches');
    entries.set([]);
    fixture.detectChanges();
    expect(el('[data-testid=log-empty]').textContent).toContain('server-log.empty');
  });

  it('loads the log again with the refresh button, one request at a time', () => {
    const button = el('[data-testid=log-refresh]') as HTMLButtonElement;
    button.click();
    expect(data.refresh).toHaveBeenCalledOnce();
    refreshing.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
  });

  it('offers to retry a failed load', () => {
    status.set('error');
    fixture.detectChanges();
    (el('[data-testid=log-error] button') as HTMLButtonElement).click();
    expect(data.retry).toHaveBeenCalledOnce();
  });

  it('copies the message as it is, with the usual toast', () => {
    fixture.componentInstance.copy(ENTRIES[1].message);
    expect(clipboard.copy).toHaveBeenCalledWith('RSS updated');
    expect(toast.copied).toHaveBeenCalledOnce();
    expect(toast.showText).not.toHaveBeenCalled();
  });

  it('warns instead when the message may hold a secret, and still copies all of it', () => {
    const message = "RSS feed at 'https://t.test/rss.php?key=0123' updated.";
    fixture.componentInstance.copy(message);
    expect(clipboard.copy).toHaveBeenCalledWith(message);
    expect(toast.copied).not.toHaveBeenCalled();
    expect(toast.showText).toHaveBeenCalledExactlyOnceWith(
      'pages.settings.tab.server-log.secret-warning',
      expect.objectContaining({ type: 'warning', notifyOs: false }),
    );
  });
});
