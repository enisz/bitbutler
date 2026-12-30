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

  it('shows the client, the connection and the country on one line under the address', () => {
    const fixture = create([peer({ client: 'Transmission 4.0.6', connection: 'μTP' })]);
    const meta = cards(fixture)[0].querySelector('.bb-peer-card__meta')!.textContent!;
    expect(meta.replace(/\s+/g, ' ').trim()).toBe('Transmission 4.0.6 · μTP · Hungary');
  });

  it('leaves the country out of the line when it is unknown', () => {
    const fixture = create([peer({ country: undefined, country_code: undefined })]);
    const meta = cards(fixture)[0].querySelector('.bb-peer-card__meta')!.textContent!;
    expect(meta.replace(/\s+/g, ' ').trim()).toBe('qBittorrent/5.0 · BT');
  });

  it('shows both speeds on one line, a zero speed dimmed', () => {
    const fixture = create([peer({ dl_speed: 0, up_speed: 2693 })]);
    const [down, up] = [
      ...cards(fixture)[0].querySelectorAll('.bb-peer-card__speed'),
    ] as HTMLElement[];
    expect(down.textContent).toContain('0 B/s');
    expect(down.classList).toContain('bb-peer-card__speed--zero');
    expect(up.textContent).toContain('2.63 KB/s');
    expect(up.classList).not.toContain('bb-peer-card__speed--zero');
  });

  it('shows how much the peer has as a bar and a percent', () => {
    const fixture = create([peer({ progress: 0.96 })]);
    const card = cards(fixture)[0];
    expect(card.querySelector<HTMLElement>('app-bb-progress, .bb-peer-card__bar')).not.toBeNull();
    expect(card.querySelector('.bb-peer-card__progress')!.textContent).toContain('96%');
  });

  it('opens a peer by click, Enter and Space', () => {
    const fixture = create([peer(), peer({ ip: '10.0.0.2' })]);
    const opened: string[] = [];
    fixture.componentInstance.peerOpen.subscribe(({ ip }) => opened.push(ip));
    const [first, second] = cards(fixture);
    second.click();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    first.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    expect(opened).toEqual(['10.0.0.2', '10.0.0.1', '10.0.0.1']);
  });

  it('does not open a peer while a text is selected', () => {
    const fixture = create([peer()]);
    const open = vi.fn();
    fixture.componentInstance.peerOpen.subscribe(open);
    const selection = vi
      .spyOn(window, 'getSelection')
      .mockReturnValue({ toString: () => '10.0' } as Selection);
    cards(fixture)[0].click();
    selection.mockRestore();
    expect(open).not.toHaveBeenCalled();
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
