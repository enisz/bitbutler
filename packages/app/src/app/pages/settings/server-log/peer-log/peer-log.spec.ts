import { Clipboard } from '@angular/cdk/clipboard';
import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTimeago } from 'ngx-timeago';
import { QbLogPeerEntry } from '../../../../models/qbittorrent.model';
import { DateFormatService } from '../../../../services/date-format.service';
import { PlatformService } from '../../../../services/platform.service';
import { ToastService } from '../../../../services/toast.service';
import { LogStatus } from '../log-data.service';
import { PeerLogDataService } from '../peer-log-data.service';
import { PeerLogGrid } from '../peer-log-grid/peer-log-grid';
import { PeerLog } from './peer-log';

@Component({ selector: 'app-peer-log-grid', template: '' })
class GridStub {
  readonly entries = input<QbLogPeerEntry[]>([]);
  readonly copyText = output<string>();
}

const ENTRIES: QbLogPeerEntry[] = [
  { id: 2, ip: '2001:db8::1', timestamp: 2, blocked: false, reason: '' },
  { id: 1, ip: '192.0.2.7', timestamp: 1, blocked: true, reason: 'IP filter' },
];

describe('PeerLog', () => {
  let fixture: ComponentFixture<PeerLog>;
  const isPhone = signal(false);
  const status = signal<LogStatus>('ready');
  const entries = signal(ENTRIES);
  const data = {
    entries,
    status,
    refreshing: signal(false),
    start: vi.fn(),
    stop: vi.fn(),
    retry: vi.fn(),
    refresh: vi.fn(),
  };
  const clipboard = { copy: vi.fn() };
  const toast = { copied: vi.fn() };

  const el = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
  const shown = () => fixture.componentInstance.visible().map((entry) => entry.id);

  beforeEach(() => {
    vi.clearAllMocks();
    isPhone.set(false);
    status.set('ready');
    entries.set(ENTRIES);
    TestBed.configureTestingModule({
      imports: [PeerLog],
      providers: [
        provideTranslateService(),
        provideTimeago(),
        { provide: DateFormatService, useValue: { format: (value: number) => `date ${value}` } },
        { provide: PlatformService, useValue: { isPhone } },
        { provide: Clipboard, useValue: clipboard },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.overrideComponent(PeerLog, {
      remove: { imports: [PeerLogGrid], providers: [PeerLogDataService] },
      add: { imports: [GridStub], providers: [{ provide: PeerLogDataService, useValue: data }] },
    });
    fixture = TestBed.createComponent(PeerLog);
    fixture.componentRef.setInput('serverId', 'a');
    fixture.detectChanges();
  });

  it('follows the log of its server, and none while it has none', () => {
    expect(data.start).toHaveBeenCalledExactlyOnceWith('a');
    fixture.componentRef.setInput('serverId', null);
    fixture.detectChanges();
    expect(data.stop).toHaveBeenCalledOnce();
  });

  it('filters by event', () => {
    const blocked = el('[data-testid=log-event-blocked]');
    blocked.click();
    fixture.detectChanges();
    expect(blocked.getAttribute('aria-pressed')).toBe('false');
    expect(shown()).toEqual([2]);
    el('[data-testid=log-event-banned]').click();
    expect(shown()).toEqual([]);
  });

  it.each([
    ['192.0', [1]],
    ['DB8', [2]],
    [' ip filter ', [1]],
    ['', [2, 1]],
  ])('searches the address and the reason for "%s"', (text, ids) => {
    const search = el('[data-testid=log-search]') as HTMLInputElement;
    search.value = text;
    search.dispatchEvent(new Event('input'));
    expect(shown()).toEqual(ids);
  });

  it('shows cards on a phone, with a reason only where there is one, and copies the address', () => {
    expect(el('app-peer-log-grid')).toBeTruthy();
    isPhone.set(true);
    fixture.detectChanges();
    const [banned, blocked] = fixture.nativeElement.querySelectorAll('[data-testid=log-card]');
    expect(blocked.textContent).toContain('event.blocked');
    expect(blocked.textContent).toContain('· IP filter');
    expect(banned.textContent).toContain('event.banned');
    expect(banned.textContent).not.toContain('·');

    blocked.click();
    expect(clipboard.copy).toHaveBeenCalledExactlyOnceWith('192.0.2.7');
    expect(toast.copied).toHaveBeenCalledOnce();
  });

  it('explains an empty log, and offers to retry a failed load', () => {
    entries.set([]);
    fixture.detectChanges();
    expect(el('[data-testid=log-empty]').textContent).toContain('peers.empty');
    status.set('error');
    fixture.detectChanges();
    (el('[data-testid=log-error] button') as HTMLButtonElement).click();
    expect(data.retry).toHaveBeenCalledOnce();
  });
});
