import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlatformService } from '../../../../services/platform.service';
import { QbPollingService } from '../../../../services/qb-polling.service';
import { RssStoreService } from '../../../../services/rss-store.service';
import { RssTopBar } from './rss-top-bar';

describe('RssTopBar', () => {
  it('shows a lost connection in place of the refresh interval', () => {
    const linkState = signal<'connected' | 'reconnecting'>('connected');
    TestBed.configureTestingModule({
      imports: [RssTopBar],
      providers: [
        {
          provide: PlatformService,
          useValue: { isPhone: signal(false), compactToolbar: signal(false) },
        },
        { provide: QbPollingService, useValue: { linkState } },
        {
          provide: RssStoreService,
          useValue: {
            feeds: signal([{}]),
            options: signal({ processing: true, interval: 30 }),
            refreshing: signal(false),
            hasUnreadShown: signal(false),
          },
        },
      ],
    });
    const fixture: ComponentFixture<RssTopBar> = TestBed.createComponent(RssTopBar);
    const id = (name: string) => fixture.nativeElement.querySelector(`[data-testid="${name}"]`);
    fixture.detectChanges();
    expect(id('rss-interval')).not.toBeNull();
    expect(id('rss-reconnecting')).toBeNull();

    linkState.set('reconnecting');
    fixture.detectChanges();
    expect(id('rss-interval')).toBeNull();
    expect(id('rss-reconnecting')).not.toBeNull();
  });
});
