import { TestBed } from '@angular/core/testing';
import { QbTorrentTracker } from '../../../../models/qbittorrent.model';
import { TrackersList } from './trackers-list';

const tracker = (patch: Partial<QbTorrentTracker> = {}): QbTorrentTracker =>
  ({
    url: 'udp://tracker.example.org:6969/announce',
    status: 2,
    tier: 0,
    num_peers: 10,
    num_seeds: 5,
    num_leeches: 3,
    num_downloaded: 100,
    msg: '',
    ...patch,
  }) as QbTorrentTracker;

describe('TrackersList', () => {
  const create = (trackers: QbTorrentTracker[], loading = false) => {
    const fixture = TestBed.createComponent(TrackersList);
    fixture.componentRef.setInput('trackers', trackers);
    fixture.componentRef.setInput('loading', loading);
    fixture.detectChanges();
    return fixture;
  };

  const cards = (fixture: ReturnType<typeof create>): HTMLElement[] =>
    [...fixture.nativeElement.querySelectorAll('[data-testid="tracker-card"]')] as HTMLElement[];

  const KEY = 'components.modals.torrent-details.trackers.col-def.';

  it('renders one card per tracker with url and status', () => {
    const fixture = create([
      tracker(),
      tracker({ url: 'https://other.example/announce', status: 4 }),
    ]);
    const items = cards(fixture);
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('udp://tracker.example.org:6969/announce');
    const status = items[0].querySelector('[data-testid="tracker-status"]') as HTMLElement;
    expect(status.textContent).toContain('trackers.status.working');
    expect(status.classList).toContain('text-success');
    const bad = items[1].querySelector('[data-testid="tracker-status"]') as HTMLElement;
    expect(bad.classList).toContain('text-danger');
  });

  it('shows seeds, leeches, peers and downloaded with their labels', () => {
    const fixture = create([
      tracker({ num_seeds: 1270, num_leeches: 52, num_peers: 1, num_downloaded: 3410 }),
    ]);
    const stats = [...cards(fixture)[0].querySelectorAll('[data-testid="tracker-stat"]')];
    expect(stats.map((s) => s.querySelector('.bb-stat__value')?.textContent?.trim())).toEqual([
      '1270',
      '52',
      '1',
      '3410',
    ]);
    expect(stats.map((s) => s.querySelector('.bb-stat__label')?.textContent?.trim())).toEqual([
      KEY + 'num_seeds',
      KEY + 'num_leeches',
      KEY + 'num_peers',
      KEY + 'num_downloaded',
    ]);
  });

  it('shows - for -1 values', () => {
    const fixture = create([tracker({ num_peers: -1 })]);
    const values = [...cards(fixture)[0].querySelectorAll('.bb-stat__value')].map((v) =>
      v.textContent?.trim(),
    );
    expect(values[2]).toBe('-');
  });

  it('shows the tracker message only when present', () => {
    const fixture = create([tracker({ msg: 'unregistered torrent' }), tracker({ url: 'b' })]);
    const items = cards(fixture);
    expect(items[0].textContent).toContain('unregistered torrent');
    expect(items[1].querySelector('[data-testid="tracker-message"]')).toBeNull();
  });

  it('keeps the loading and empty messages', () => {
    expect(
      create([], true).nativeElement.querySelector('[data-testid="trackers-loading"]'),
    ).not.toBeNull();
    expect(
      create([], false).nativeElement.querySelector('[data-testid="trackers-empty"]'),
    ).not.toBeNull();
  });
});
