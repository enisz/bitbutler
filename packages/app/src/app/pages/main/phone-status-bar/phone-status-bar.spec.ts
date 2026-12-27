import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { QbPollingService } from '../../../services/qb-polling.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { PhoneStatusBar } from './phone-status-bar';

describe('PhoneStatusBar', () => {
  let fixture: ComponentFixture<PhoneStatusBar>;
  const state = signal<Record<string, unknown> | null>(null);
  const linkState = signal<'connected' | 'reconnecting'>('connected');

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    state.set({ dl_info_speed: 2048, up_info_speed: 1024, free_space_on_disk: 4096 });
    linkState.set('connected');
    TestBed.configureTestingModule({
      imports: [PhoneStatusBar, TranslateModule.forRoot()],
      providers: [
        { provide: ServerStateStoreService, useValue: { state } },
        { provide: QbPollingService, useValue: { linkState } },
      ],
    });
    fixture = TestBed.createComponent(PhoneStatusBar);
    fixture.detectChanges();
  });

  it('shows download, upload and free space', () => {
    expect(q('status-down').textContent).toContain('2');
    expect(q('status-up').textContent).toContain('1');
    expect(q('status-free').textContent).toContain('4');
  });

  // The toast about a lost connection fades; the footer must keep saying the numbers are stale.
  it('shows reconnecting instead of the speeds while the link is down', () => {
    linkState.set('reconnecting');
    fixture.detectChanges();
    expect(q('status-reconnecting').textContent).toContain(
      'pages.main.server-state.status.reconnecting',
    );
    expect(q('status-down')).toBeNull();
  });

  it('returns to the speeds once the link is back', () => {
    linkState.set('reconnecting');
    fixture.detectChanges();
    linkState.set('connected');
    fixture.detectChanges();
    expect(q('status-reconnecting')).toBeNull();
    expect(q('status-down')).not.toBeNull();
  });

  it('tap opens the transfer sheet', () => {
    expect(fixture.nativeElement.querySelector('.bb-sheet')).toBeNull();
    q('status-open').click();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('app-transfer-sheet .bb-transfer__row'),
    ).not.toBeNull();
  });
});
