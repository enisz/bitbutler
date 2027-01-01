import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { Bittorrent } from './bittorrent';

const PREFS: any = {
  dht: true,
  pex: true,
  lsd: false,
  encryption: 1,
  anonymous_mode: false,
  ip_filter_enabled: false,
  ip_filter_path: '',
  ip_filter_trackers: false,
};

describe('Bittorrent', () => {
  let fixture: ComponentFixture<Bittorrent>;
  let component: Bittorrent;
  let setPreferences: ReturnType<typeof vi.fn>;
  let preferences: ReturnType<typeof vi.fn>;
  let danger: ReturnType<typeof vi.fn>;
  const flush = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const find = (selector: string) => fixture.nativeElement.querySelector(selector);
  const rows = () =>
    [...fixture.nativeElement.querySelectorAll('.bb-banned__ip')].map((row) => row.textContent);
  const ban = async (text: string) => {
    find('.bb-banned__add input').value = text;
    find('[data-testid=ban-ip]').click();
    await flush();
  };

  beforeEach(() => {
    setPreferences = vi.fn().mockResolvedValue(undefined);
    preferences = vi.fn().mockResolvedValue({ banned_IPs: '1.1.1.1\n2.2.2.2' });
    danger = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        QbSettingsStateService,
        { provide: QbService, useValue: { app: { preferences, setPreferences } } },
        { provide: ToastService, useValue: { danger } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
      ],
    });
    TestBed.inject(QbSettingsStateService).setPreferences({
      ...PREFS,
      banned_IPs: '1.1.1.1\n2.2.2.2',
    });
    fixture = TestBed.createComponent(Bittorrent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the stored values', () => {
    expect(component.form.getRawValue()).toEqual(PREFS);
    expect(rows()).toEqual(['1.1.1.1', '2.2.2.2']);
  });

  it('saves only what has changed', async () => {
    component.form.controls.encryption.setValue(0);
    await flush();

    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', { encryption: 0 });
  });

  it('switches the filter on only once it has a file', async () => {
    component.form.controls.ip_filter_enabled.setValue(true);
    await flush();
    expect(setPreferences).not.toHaveBeenCalled();
    expect(find('[data-testid=ip-filter-incomplete]')).not.toBeNull();

    component.form.controls.ip_filter_path.setValue('/config/ipfilter.dat');
    await flush();
    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', {
      ip_filter_enabled: true,
      ip_filter_path: '/config/ipfilter.dat',
    });
  });

  it('bans an address and keeps those banned since the pane was opened', async () => {
    preferences.mockResolvedValue({ banned_IPs: '1.1.1.1\n2.2.2.2\n9.9.9.9' });

    await ban(' 2001:DB8::0:1 ');

    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', {
      banned_IPs: '1.1.1.1\n2.2.2.2\n2001:db8::1\n9.9.9.9',
    });
    expect(rows()).toEqual(['1.1.1.1', '2.2.2.2', '2001:db8::1', '9.9.9.9']);
    expect(find('.bb-banned__add input').value).toBe('');
  });

  it('marks what is not an address', async () => {
    await ban('1.2.3');

    expect(setPreferences).not.toHaveBeenCalled();
    expect(find('.bb-banned__add input').classList).toContain('is-invalid');
  });

  it('lifts a ban', async () => {
    find('[data-testid=lift-ban]').click();
    await flush();

    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', { banned_IPs: '2.2.2.2' });
    expect(rows()).toEqual(['2.2.2.2']);
  });

  it('keeps the list and the typed address when it cannot be saved', async () => {
    setPreferences.mockRejectedValue(new Error('nope'));

    await ban('3.3.3.3');

    expect(rows()).toEqual(['1.1.1.1', '2.2.2.2']);
    expect(find('.bb-banned__add input').value).toBe('3.3.3.3');
    expect(danger).toHaveBeenCalledTimes(1);
  });
});
