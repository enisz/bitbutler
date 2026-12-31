import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QbAppPreferences } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { QbSettingsStateService } from '../qb-settings-state.service';
import { QbRss } from './rss';

describe('QbRss', () => {
  let fixture: ComponentFixture<QbRss>;
  const setPreferences = vi.fn();
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  beforeEach(() => {
    setPreferences.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [QbRss],
      providers: [
        QbSettingsStateService,
        { provide: QbService, useValue: { app: { setPreferences } } },
        { provide: ToastService, useValue: { danger: vi.fn() } },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
      ],
    });
    TestBed.inject(QbSettingsStateService).setPreferences({
      rss_processing_enabled: true,
      rss_refresh_interval: 15,
      rss_max_articles_per_feed: 200,
      rss_auto_downloading_enabled: false,
    } as QbAppPreferences);
    fixture = TestBed.createComponent(QbRss);
    fixture.detectChanges();
  });

  it('shows the settings of the server and sends only what changes', async () => {
    const { form } = fixture.componentInstance;
    expect(form.getRawValue()).toEqual({
      rss_processing_enabled: true,
      rss_refresh_interval: 15,
      rss_max_articles_per_feed: 200,
      rss_auto_downloading_enabled: false,
    });
    form.controls.rss_auto_downloading_enabled.setValue(true);
    await flush();
    expect(setPreferences.mock.calls).toEqual([['s1', { rss_auto_downloading_enabled: true }]]);
  });

  it('does not send an interval of nothing', async () => {
    fixture.componentInstance.form.controls.rss_refresh_interval.setValue(0);
    await flush();
    expect(setPreferences).not.toHaveBeenCalled();
  });
});
