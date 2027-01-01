import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { QbTorrentPeer } from '../../models/torrent.model';
import { GridContextMenuService } from '../../pages/main/grid/context-menu/grid-context-menu.service';
import { PeerBanService } from '../../services/peer-ban.service';
import { PeerDetails } from './peer-details';

const peer = (patch: Partial<QbTorrentPeer> = {}): QbTorrentPeer => ({
  ip: '10.0.0.1',
  port: 6881,
  client: 'qBittorrent/5.3.2',
  peer_id_client: '-qB5320-',
  dl_speed: 0,
  up_speed: 2048,
  progress: 0.387,
  downloaded: 0,
  uploaded: 1024,
  relevance: 0,
  flags: 'U I',
  flags_desc: '',
  country: 'Croatia',
  country_code: 'HR',
  connection: 'μTP',
  files: 'a/one.mkv\na/two.mkv',
  ...patch,
});

describe('PeerDetails', () => {
  let fixture: ComponentFixture<PeerDetails>;
  const peers = signal<QbTorrentPeer[]>([]);
  const copyToClipboard = vi.fn();
  const close = vi.fn();
  const ban = vi.fn();

  const get = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const value = (id: string) => get(`peer-${id}`)?.querySelector('dd')?.textContent?.trim();
  const progress = () => get('peer-progress')?.textContent?.trim();
  const show = (opened: QbTorrentPeer) => {
    peers.set([peer({ ip: '10.0.0.9' }), opened]);
    fixture = TestBed.createComponent(PeerDetails);
    fixture.componentRef.setInput('peer', opened);
    fixture.componentRef.setInput('peers', peers);
    fixture.detectChanges();
  };

  beforeEach(() => {
    copyToClipboard.mockReset();
    close.mockReset();
    ban.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: NgbActiveModal, useValue: { close, dismiss: vi.fn() } },
        { provide: PeerBanService, useValue: { ban } },
        { provide: GridContextMenuService, useValue: { copyToClipboard } },
      ],
    });
  });

  it('closes once the peer is banned', async () => {
    show(peer());
    ban.mockResolvedValue(false);
    get('peer-ban')!.click();
    await fixture.whenStable();
    expect(ban).toHaveBeenCalledWith('10.0.0.1');
    expect(close).not.toHaveBeenCalled();

    ban.mockResolvedValue(true);
    get('peer-ban')!.click();
    await fixture.whenStable();
    expect(close).toHaveBeenCalled();
  });

  it('shows everything that is known about the peer', () => {
    show(peer());
    expect(fixture.nativeElement.querySelector('.modal-title').textContent).toContain(
      'components.modals.peer-details.title',
    );
    expect(value('address')).toBe('10.0.0.1:6881');
    expect(value('country')).toBe('Croatia');
    expect(get('peer-country')!.querySelector('.fi-hr')).not.toBeNull();
    expect(value('connection')).toBe('μTP');
    expect(value('client')).toBe('qBittorrent/5.3.2');
    expect(value('peer-id-client')).toBe('-qB5320-');
    expect(progress()).toBe('38.7%');
    expect(get('peer-download')?.textContent).toContain('0 B/s');
    expect(get('peer-upload')?.textContent).toContain('2 KB/s');
    expect(get('peer-upload')?.textContent).toContain('peer-details.upload-sub');
    expect(value('relevance')).toBe('0.0%');
    const letters = [...get('peer-flags')!.querySelectorAll('.bb-peer__letter')];
    expect(letters.map((e) => e.textContent)).toEqual(['U', 'I']);
    expect(get('peer-files')!.querySelectorAll('li')).toHaveLength(2);
    expect(get('peer-last-values')).toBeNull();
  });

  it('leaves out what the server did not send', () => {
    show({ ip: '10.0.0.1', port: 6881, client: 'x' } as QbTorrentPeer);
    expect(value('client')).toBe('x');
    for (const id of [
      'country',
      'peer-id-client',
      'progress',
      'download',
      'upload',
      'relevance',
      'flags',
      'files',
    ]) {
      expect(get(`peer-${id}`)).toBeNull();
    }
    expect(fixture.nativeElement.textContent).not.toMatch(/undefined|NaN/);
  });

  it('leaves out an unknown country, which qBittorrent calls N/A', () => {
    show(peer({ country: 'N/A', country_code: '' }));
    expect(get('peer-country')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('N/A');
  });

  it('follows the peer, keeps its last values after it left, and notices its return', () => {
    show(peer());
    peers.set([peer({ progress: 0.5 })]);
    fixture.detectChanges();
    expect(progress()).toBe('50.0%');

    peers.set([]);
    fixture.detectChanges();
    expect(progress()).toBe('50.0%');
    expect(get('peer-last-values')).not.toBeNull();

    peers.set([peer({ progress: 0.6 })]);
    fixture.detectChanges();
    expect(progress()).toBe('60.0%');
    expect(get('peer-state')?.textContent).toContain('peer-details.connected');
    expect(get('peer-last-values')).toBeNull();
  });

  it('shows the values it was opened with when the peer left before', () => {
    show(peer());
    peers.set([]);
    fixture = TestBed.createComponent(PeerDetails);
    fixture.componentRef.setInput('peer', peer());
    fixture.componentRef.setInput('peers', peers);
    fixture.detectChanges();
    expect(progress()).toBe('38.7%');
    expect(get('peer-last-values')).not.toBeNull();
  });

  it('copies the address, an IPv6 one in brackets', () => {
    show(peer({ ip: '2001:db8::1' }));
    get('peer-copy')!.click();
    expect(copyToClipboard).toHaveBeenCalledWith(
      '[2001:db8::1]:6881',
      'components.modals.peer-details.address',
    );
  });
});
