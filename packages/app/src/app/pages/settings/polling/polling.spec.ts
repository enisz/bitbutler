import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerSettingsService } from '../../../services/server-settings.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ServerSettingsFormService } from '../server-settings-form.service';
import { Polling } from './polling';

describe('Polling', () => {
  let fixture: ComponentFixture<Polling>;
  const isPhone = signal(false);
  const root = (): HTMLElement => fixture.nativeElement;
  const option = (id: 'foreground' | 'background'): HTMLElement =>
    root().querySelector(`[data-testid="polling-${id}"]`)!;

  beforeEach(async () => {
    isPhone.set(false);
    await TestBed.configureTestingModule({
      imports: [Polling],
      providers: [
        ServerSettingsFormService,
        { provide: ServerStoreService, useValue: { currentServerId: signal(null) } },
        { provide: PlatformService, useValue: { isPhone, formFactor: signal('desktop') } },
        {
          provide: ServerSettingsService,
          useValue: {
            reload: vi.fn().mockResolvedValue({
              pathMappings: [],
              polling: { foreground: 2000, background: 5000 },
            }),
            save: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: QbService,
          useValue: { app: { preferences: vi.fn().mockResolvedValue({ save_path: '/data' }) } },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(Polling);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  });

  it('renders the polling card once the settings are loaded', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('app-bb-section-card')).toHaveLength(1);
  });

  it('shows each interval with a slider, without a read-only field or help popovers', () => {
    for (const id of ['foreground', 'background'] as const) {
      expect(option(id).querySelector('input[type="range"]')).not.toBeNull();
      expect(option(id).querySelector('.bb-polling__value')).not.toBeNull();
    }
    expect(root().querySelector('input[type="number"]')).toBeNull();
    expect(root().querySelector('bb-popover')).toBeNull();
    expect(root().querySelector('.bb-option__note')).toBeNull();
  });

  it('explains each interval under its label', () => {
    expect(option('foreground').textContent).toContain(
      'pages.settings.tab.server.server-settings-form.polling.foreground-help',
    );
    expect(option('background').textContent).toContain(
      'pages.settings.tab.server.server-settings-form.polling.background-help',
    );
  });

  it('warns only for an interval under 2 seconds', () => {
    fixture.componentInstance.serverSettingsForm.controls.polling.controls.foreground.setValue(
      1500,
    );
    fixture.detectChanges();
    expect(option('foreground').querySelector('.bb-polling__warning')).not.toBeNull();
    expect(option('background').querySelector('.bb-polling__warning')).toBeNull();
  });

  it('uses the short labels on a phone', () => {
    isPhone.set(true);
    fixture.detectChanges();
    expect(option('foreground').textContent).toContain(
      'pages.settings.tab.server.server-settings-form.polling.foreground-short',
    );
  });

  it('formats the seconds for the language', () => {
    expect(fixture.componentInstance.seconds(2500, 'hu')).toBe('2,5');
    expect(fixture.componentInstance.seconds(2500, 'us')).toBe('2.5');
    expect(fixture.componentInstance.seconds(10000, 'us')).toBe('10');
  });
});
