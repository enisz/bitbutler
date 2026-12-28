import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { CommandBusService } from '../../../services/command-bus.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { ServerStateStoreService } from '../../../services/server-state-store.service';
import { TransferSheet } from './transfer-sheet';

describe('TransferSheet', () => {
  let fixture: ComponentFixture<TransferSheet>;
  const emit = vi.fn();
  const linkState = signal('connected');
  const state = signal<Record<string, unknown> | null>(null);

  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    emit.mockReset();
    linkState.set('connected');
    state.set({
      connection_status: 'firewalled',
      dht_nodes: 321,
      dl_rate_limit: 0,
      up_rate_limit: 1024,
      use_alt_speed_limits: true,
      dl_info_speed: 2048,
      up_info_speed: 0,
      free_space_on_disk: 5 * 1024 ** 3,
    });
    TestBed.configureTestingModule({
      imports: [TransferSheet, TranslateModule.forRoot()],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        { provide: ServerStateStoreService, useValue: { state } },
        { provide: QbPollingService, useValue: { linkState } },
      ],
    });
    fixture = TestBed.createComponent(TransferSheet);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('shows the translated connection status and the DHT nodes', () => {
    expect(q('transfer-connection').textContent).toContain(
      'pages.main.server-state.status.firewalled',
    );
    expect(q('transfer-dht').textContent).toContain('321');

    linkState.set('reconnecting');
    fixture.detectChanges();
    expect(q('transfer-connection').textContent).toContain(
      'pages.main.server-state.status.reconnecting',
    );
  });

  it.each(['transfer-start-all', 'transfer-stop-all'])(
    '%s is an outlined split button with an icon',
    (button) => {
      expect(q(button).classList).toContain('btn-split');
      expect(q(button).classList).toContain('btn-outline-primary');
      expect(q(button).querySelector('.btn-icon')).not.toBeNull();
    },
  );

  it.each(['transfer-dl-limit', 'transfer-up-limit'])(
    '%s opens the global transfer limit and closes the sheet',
    (row) => {
      q(row).click();
      expect(emit).toHaveBeenCalledWith({ type: 'UI_LIMIT_TRANSFER', target: 'global' });
      expect(fixture.componentInstance.open()).toBe(false);
    },
  );

  it('shows the current speeds next to their limits, and the free space', () => {
    expect(q('transfer-dl-speed').textContent).toContain('2');
    expect(q('transfer-dl-limit').textContent).toContain('pages.main.transfer.limit');
    expect(q('transfer-up-speed').textContent).toContain('0');
    expect(q('transfer-free').textContent).toContain('5');
  });

  it('renders the alternative limits switch with the app switch style', () => {
    const toggle = q('transfer-turtle') as HTMLInputElement;
    expect(toggle.classList.contains('bb-ctl-input')).toBe(true);
    expect(toggle.parentElement?.classList.contains('bb-ctl')).toBe(true);
  });

  it('turtle switch falls back to the server state when the toggle did not take', () => {
    const toggle = q('transfer-turtle') as HTMLInputElement;
    toggle.click();
    expect(toggle.checked).toBe(false);

    // The next poll still reports the alternative limits on.
    state.set({ ...state()!, use_alt_speed_limits: true });
    fixture.detectChanges();

    expect(toggle.checked).toBe(true);
  });

  it('turtle switch reflects and toggles the alternative limits', () => {
    const toggle = q('transfer-turtle') as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    toggle.click();
    expect(emit).toHaveBeenCalledWith({ type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' });
  });

  it.each([
    ['transfer-start-all', 'TORRENT_RESUME_ALL'],
    ['transfer-stop-all', 'TORRENT_PAUSE_ALL'],
  ])('%s emits %s', (button, type) => {
    q(button).click();
    expect(emit).toHaveBeenCalledWith({ type });
  });
});
