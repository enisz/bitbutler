import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommandBusService } from '../../../services/command-bus.service';
import { RssStoreService } from '../../../services/rss-store.service';
import { TorrentStatsService } from '../../../services/torrent-stats.service';
import { ViewNav } from './view-nav';

describe('ViewNav', () => {
  let fixture: ComponentFixture<ViewNav>;
  const problemCount = signal(0);
  const unreadCount = signal(0);
  const emit = vi.fn();
  const q = (id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

  beforeEach(() => {
    problemCount.set(0);
    unreadCount.set(0);
    emit.mockReset();
    TestBed.configureTestingModule({
      imports: [ViewNav],
      providers: [
        { provide: TorrentStatsService, useValue: { problemCount } },
        { provide: RssStoreService, useValue: { unreadCount } },
        { provide: CommandBusService, useValue: { emit } },
      ],
    });
    fixture = TestBed.createComponent(ViewNav);
    fixture.componentRef.setInput('active', 'torrent-list');
    fixture.detectChanges();
  });

  it('marks the current view and opens the other one', () => {
    expect(q('view-torrent-list').getAttribute('aria-current')).toBe('page');
    expect(q('view-overview').getAttribute('aria-current')).toBeNull();
    q('view-overview').click();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_VIEW_SELECT', viewId: 'overview' });
  });

  it('shows the number of unread articles, up to three digits', () => {
    expect(q('rss-badge')).toBeNull();
    unreadCount.set(1200);
    fixture.detectChanges();
    expect(q('rss-badge').textContent).toContain('999+');
  });

  it('shows the number of problems only when there are any, also when collapsed', () => {
    expect(q('overview-badge')).toBeNull();
    problemCount.set(3);
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();
    expect(q('overview-badge').textContent).toContain('3');
    expect(q('view-overview').getAttribute('aria-label')).toBe('pages.main.view-nav.overview');
  });
});
