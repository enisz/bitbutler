import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { Connection } from './connection';

const PREFS: any = {
  listen_port: 6881,
  upnp: true,
  bittorrent_protocol: 0,
  max_connec: 500,
  max_connec_per_torrent: 100,
  max_uploads: -1,
  max_uploads_per_torrent: 4,
  proxy_type: 'None',
  proxy_ip: '',
  proxy_port: 8080,
  proxy_auth_enabled: false,
  proxy_username: '',
  proxy_password: '',
  proxy_hostname_lookup: false,
  proxy_bittorrent: true,
  proxy_peer_connections: false,
  proxy_rss: true,
  proxy_misc: true,
};

describe('Connection', () => {
  let fixture: ComponentFixture<Connection>;
  let component: Connection;
  let setPreferences: ReturnType<typeof vi.fn>;
  let connectionStatus: ReturnType<typeof vi.fn>;
  let signedIn: ReturnType<typeof signal<boolean>>;
  const flush = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const find = (selector: string) => fixture.nativeElement.querySelector(selector);

  const create = async (prefs: object = PREFS, url = '/settings/connection') => {
    setPreferences = vi.fn().mockResolvedValue(undefined);
    connectionStatus = vi.fn().mockResolvedValue('firewalled');
    signedIn = signal(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateService(),
        QbSettingsStateService,
        {
          provide: QbService,
          useValue: { app: { setPreferences }, transfer: { connectionStatus } },
        },
        { provide: ToastService, useValue: { danger: vi.fn() } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1'), signedIn } },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue(url);
    TestBed.inject(QbSettingsStateService).setPreferences(prefs as never);
    fixture = TestBed.createComponent(Connection);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await flush();
  };

  afterEach(() => vi.useRealTimers());

  it('shows the stored values and saves nothing by itself', async () => {
    await create();

    expect(component.form.getRawValue()).toEqual(PREFS);
    expect(setPreferences).not.toHaveBeenCalled();
  });

  it('shows whether the server can be reached', async () => {
    await create();

    expect(connectionStatus).toHaveBeenCalledWith('s1');
    expect(find('.bb-connection__dot--firewalled')).not.toBeNull();
  });

  it('shows no status when the server does not answer', async () => {
    await create();
    connectionStatus.mockRejectedValue(new Error('gone'));
    component.form.controls.listen_port.setValue(50000);
    await flush();
    await flush();

    expect(find('[data-testid=connection-status]')).toBeNull();
  });

  it('does not ask the server while another pane is open', async () => {
    await create(PREFS, '/settings/bandwidth');

    expect(connectionStatus).not.toHaveBeenCalled();
  });

  it('asks again after the port has been changed', async () => {
    await create();
    connectionStatus.mockClear();

    component.form.controls.listen_port.setValue(50000);
    await flush();
    await flush();

    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', { listen_port: 50000 });
    expect(connectionStatus).toHaveBeenCalledTimes(1);
  });

  it('asks every 10 seconds, until it is closed', async () => {
    await create();
    fixture.destroy();
    vi.useFakeTimers();
    connectionStatus.mockClear();
    fixture = TestBed.createComponent(Connection);
    fixture.detectChanges();
    expect(connectionStatus).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(20_000);
    expect(connectionStatus).toHaveBeenCalledTimes(3);

    fixture.destroy();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(connectionStatus).toHaveBeenCalledTimes(3);
  });

  it('picks a random port that no service has reserved', async () => {
    await create();

    find('[data-testid=random-port]').click();

    const port = component.form.controls.listen_port.value;
    expect(port).toBeGreaterThanOrEqual(49152);
    expect(port).toBeLessThanOrEqual(65535);
  });

  it.each([-1, 65536, 1.5, null])('never sends %s as a port', async (value) => {
    await create();

    component.form.controls.listen_port.setValue(value as number);
    await flush();

    expect(setPreferences).not.toHaveBeenCalled();
  });

  it('saves a proxy only once it has an address', async () => {
    await create();

    component.form.controls.proxy_type.setValue('SOCKS5');
    await flush();
    expect(setPreferences).not.toHaveBeenCalled();
    expect(find('[data-testid=proxy-incomplete]')).not.toBeNull();

    component.form.controls.proxy_ip.setValue(' 10.8.0.1 ');
    await flush();
    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', {
      proxy_type: 'SOCKS5',
      proxy_ip: '10.8.0.1',
    });
    expect(find('[data-testid=proxy-incomplete]')).toBeNull();
  });

  it('can switch off a proxy', async () => {
    await create({ ...PREFS, proxy_type: 'HTTP', proxy_ip: '10.8.0.1' });

    component.form.controls.proxy_type.setValue('None');
    await flush();

    expect(setPreferences).toHaveBeenCalledExactlyOnceWith('s1', { proxy_type: 'None' });
    expect(find('#proxy-ip')).toBeNull();
  });

  it('shows the login only where the proxy has one', async () => {
    await create({ ...PREFS, proxy_type: 'SOCKS5', proxy_ip: 'p', proxy_auth_enabled: true });
    expect(find('#proxy-password')).not.toBeNull();

    component.form.controls.proxy_type.setValue('SOCKS4');
    await flush();
    expect(find('#proxy-password')).toBeNull();
    expect(find('#proxy-auth-enabled')).toBeNull();
  });

  it('leaves out what an older qBittorrent does not know', async () => {
    const { bittorrent_protocol: _protocol, ...older } = PREFS;
    await create({ ...older, proxy_type: 0 });

    expect(find('ng-select')).toBeNull();
  });
});
