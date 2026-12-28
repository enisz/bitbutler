import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DateFormatService } from '../../../services/date-format.service';
import { PlatformService } from '../../../services/platform.service';
import { GeneralSettingsFormService } from '../general-settings-form.service';
import { Notifications } from './notifications';

describe('Notifications', () => {
  let fixture: ComponentFixture<Notifications>;

  async function create(osNotifications = true): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        GeneralSettingsFormService,
        { provide: DateFormatService, useValue: { applyFromSettings: vi.fn() } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    const platform = TestBed.inject(PlatformService);
    vi.spyOn(platform, 'can').mockImplementation(
      (capability) => capability !== 'osNotifications' || osNotifications,
    );
    fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('renders the system and in-app notification cards', async () => {
    const root = await create();

    expect(root.querySelectorAll('app-bb-section-card')).toHaveLength(2);
    expect(root.querySelector('#notifications-os-enabled')).not.toBeNull();
    expect(root.querySelector('#notifications-app-enabled')).not.toBeNull();
  });

  it('has no system notifications where the app does not send any', async () => {
    const root = await create(false);

    expect(root.querySelector('#notifications-os-enabled')).toBeNull();
    expect(root.querySelector('#notifications-app-enabled')).not.toBeNull();
  });

  it('has no toast position choice', async () => {
    const root = await create();
    expect(root.querySelector('#notifications-app-position-label')).toBeNull();
    expect(root.querySelector('.bb-notification-positions')).toBeNull();
  });
});
