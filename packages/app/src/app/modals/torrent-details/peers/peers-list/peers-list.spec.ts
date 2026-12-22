import { TestBed } from '@angular/core/testing';
import { QbTorrentPeer } from '../../../../models/torrent.model';
import { PeersList } from './peers-list';

const peer = (patch: Partial<QbTorrentPeer> = {}): QbTorrentPeer =>
  ({
    ip: '10.0.0.1',
    port: 6881,
    client: 'qBittorrent/5.0',
    dl_speed: 2048,
    up_speed: 0,
    progress: 0.5,
    downloaded: 0,
    uploaded: 0,
    relevance: 1,
    flags: 'D',
    flags_desc: '',
    country: 'Hungary',
    country_code: 'HU',
    connection: 'BT',
    files: '',
    ...patch,
  }) as QbTorrentPeer;

describe('PeersList', () => {
  const create = (peers: QbTorrentPeer[], loading = false) => {
    const fixture = TestBed.createComponent(PeersList);
    fixture.componentRef.setInput('peers', peers);
    fixture.componentRef.setInput('loading', loading);
    fixture.detectChanges();
    return fixture;
  };

  const cards = (fixture: ReturnType<typeof create>): HTMLElement[] =>
    [...fixture.nativeElement.querySelectorAll('[data-testid="peer-card"]')] as HTMLElement[];

  const KEY = 'components.modals.torrent-details.peers.col-def.';

  const statValues = (card: HTMLElement) =>
    [...card.querySelectorAll('[data-testid="peer-stat"] .bb-stat__value')].map((v) =>
      v.textContent?.trim(),
    );

  it('renders one card per peer with address and client', () => {
    const fixture = create([
      peer({ ip: '39.40.28.47', port: 52471, client: 'libtorrent/1.2.2.0' }),
      peer({ ip: '10.0.0.2', port: 51413 }),
    ]);
    const items = cards(fixture);
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('39.40.28.47:52471');
    expect(items[0].textContent).toContain('libtorrent/1.2.2.0');
  });

  it('shows progress, download, upload and connection', () => {
    const fixture = create([
      peer({ progress: 0.96, dl_speed: 0, up_speed: 2693, connection: 'BT' }),
    ]);
    const card = cards(fixture)[0];
    expect(statValues(card)).toEqual(['96%', '0 B/s', '2.63 KB/s', 'BT']);
    expect([...card.querySelectorAll('.bb-stat__label')].map((l) => l.textContent?.trim())).toEqual(
      [KEY + 'progress', KEY + 'dl_speed', KEY + 'up_speed', KEY + 'connection'],
    );
  });

  it('shows 0 B/s speeds instead of hiding them', () => {
    const fixture = create([peer({ dl_speed: 0, up_speed: 0 })]);
    const values = statValues(cards(fixture)[0]);
    expect(values[1]).toBe('0 B/s');
    expect(values[2]).toBe('0 B/s');
  });

  it('shows the flags row only when flags are present', () => {
    const none = create([peer({ flags: '' })]);
    expect(cards(none)[0].querySelector('[data-testid="peer-flags"]')).toBeNull();
    const some = create([peer({ flags: 'D P', flags_desc: 'Downloading' })]);
    const el = cards(some)[0].querySelector('[data-testid="peer-flags"]') as HTMLElement;
    expect(el.textContent?.trim()).toBe('D P');
    expect(el.getAttribute('title')).toBeNull();
  });

  it('describes each known flag in a tooltip, one entry per line', () => {
    const fixture = create([peer({ flags: 'D U ?' })]);
    const el = cards(fixture)[0].querySelector('[data-testid="peer-flags"]') as HTMLElement;
    el.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    const entries = document.querySelectorAll(
      '[data-testid="peer-flags-tip"] .bb-flags-tip__entry',
    );
    expect([...entries].map((e) => e.querySelector('.bb-flags-tip__flag')?.textContent)).toEqual([
      'D',
      'U',
    ]);
  });

  it('shows the country flag before the address when a country code is present', () => {
    const withCode = create([peer({ country_code: 'HU', country: 'Hungary' })]);
    const flag = cards(withCode)[0].querySelector('[data-testid="peer-country"]');
    expect(flag?.classList).toContain('fi');
    expect(flag?.classList).toContain('fi-hu');
    expect(flag?.getAttribute('title')).toBeNull();
    expect(flag?.nextElementSibling?.classList).toContain('bb-peer-card__addr');
    const without = create([peer({ country_code: undefined })]);
    expect(cards(without)[0].querySelector('[data-testid="peer-country"]')).toBeNull();
  });

  it('wraps IPv6 addresses in brackets and allows them to wrap', () => {
    const fixture = create([peer({ ip: '2001:db8::1', port: 6881 })]);
    const addr = cards(fixture)[0].querySelector('.bb-peer-card__addr') as HTMLElement;
    expect(addr.textContent).toContain('[2001:db8::1]:6881');
  });

  it('shows the loading message while loading with no peers', () => {
    const fixture = create([], true);
    expect(fixture.nativeElement.querySelector('[data-testid="peers-loading"]')).not.toBeNull();
  });

  it('shows the empty message when there are no peers', () => {
    const fixture = create([], false);
    expect(fixture.nativeElement.querySelector('[data-testid="peers-empty"]')).not.toBeNull();
  });
});
