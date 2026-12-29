import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { provideTimeago } from 'ngx-timeago';
import { Torrent } from '../../models/torrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { TorrentProperties } from './torrent-properties';

const torrent = (hash: string, patch: Partial<Torrent> = {}): Torrent =>
  ({
    hash,
    name: `name ${hash}`,
    state: 'stalledUP',
    progress: 1,
    size: 1024,
    total_size: 1024,
    completed: 1024,
    amount_left: 0,
    added_on: 1000,
    completion_on: 1500,
    last_activity: 2000,
    seeding_time: 60,
    category: 'Films',
    tags: '',
    tracker: 'https://tracker.example/announce',
    save_path: '/downloads',
    content_path: `/downloads/${hash}`,
    uploaded: 2048,
    downloaded: 1024,
    ...patch,
  }) as Torrent;

describe('TorrentProperties', () => {
  let fixture: ComponentFixture<TorrentProperties>;
  const torrentsMap = signal(new Map<string, Torrent>());
  const files = vi.fn();

  const get = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const text = (id: string) => get(id)?.textContent?.replace(/\s+/g, ' ').trim();
  const tabs = () =>
    [...fixture.nativeElement.querySelectorAll('.nav-link')].map((e: HTMLElement) => e.dataset);
  const show = (all: Torrent[], hashes = all.map((t) => t.hash)) => {
    torrentsMap.set(new Map(all.map((t) => [t.hash, t])));
    fixture = TestBed.createComponent(TorrentProperties);
    fixture.componentRef.setInput('hashes', hashes);
    fixture.detectChanges();
  };
  const open = async (id: string) => {
    get(id)!.click();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };

  beforeEach(() => {
    files.mockReset().mockResolvedValue([{ name: 'a.mkv', size: 1024, priority: 1 }]);
    TestBed.configureTestingModule({
      imports: [TorrentProperties, TranslateModule.forRoot()],
      providers: [
        NgbActiveModal,
        provideTimeago(),
        { provide: QbService, useValue: { torrents: { files } } },
        { provide: ServerStoreService, useValue: { currentServer: signal({ id: 's' }) } },
        { provide: TorrentStoreService, useValue: { torrentsMap } },
      ],
    });
  });

  it('shows one torrent with its name, one size and no distribution', () => {
    show([torrent('a')]);
    expect(fixture.nativeElement.querySelector('.modal-title').textContent).toContain('name a');
    expect(tabs().map((d) => d['testid'])).toEqual(['tab-general', 'tab-files']);
    expect(text('size')).toContain('1 KB');
    expect(get('on-disk')).toBeNull();
    expect(text('ratio')).toContain('2.00');
    expect(get('shared')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('tracker.example');
  });

  it('tells when another torrent has the same files, also one that is not selected', () => {
    show(
      [
        torrent('a', { content_path: '/downloads/x' }),
        torrent('b', { content_path: '/downloads/x' }),
      ],
      ['a'],
    );
    expect(get('shared')).not.toBeNull();
  });

  it('shows both sizes and the rest while something is missing', () => {
    show([torrent('a', { completed: 512, amount_left: 512, total_size: 4096 })]);
    expect(text('on-disk')).toContain('512 B');
    expect(text('size')).toContain('1 KB');
    expect(text('remaining')).toContain('512 B');
    expect(text('whole-size')).toContain('4 KB');
  });

  it('does not call a torrent without metadata complete', () => {
    show([torrent('a', { state: 'metaDL', progress: 0, size: -1, total_size: -1, completed: 0 })]);
    expect(text('on-disk')).toContain('0 B');
    expect(text('size')).toContain('0 B');
  });

  it('adds up several torrents', () => {
    show([
      torrent('a', { content_path: '/downloads/x' }),
      torrent('b', { content_path: '/downloads/x' }),
      torrent('c', { state: 'error' }),
    ]);
    expect(tabs()).toHaveLength(3);
    expect(text('on-disk')).toContain('2 KB');
    expect(text('size')).toContain('3 KB');
    expect(text('shared-saving')).toContain('1 KB');
    expect(get('states')!.querySelectorAll('li')).toHaveLength(2);
  });

  it('shows the space by the chosen field', async () => {
    show([torrent('a', { tags: 'x, y' }), torrent('b', { category: 'Series' })]);
    await open('tab-distribution');
    const labels = () =>
      [...fixture.nativeElement.querySelectorAll('.bb-bar__label')].map((e: HTMLElement) =>
        e.textContent!.trim(),
      );
    expect(labels()).toEqual(['Films', 'Series']);
    await open('field-tag');
    expect(labels()).toEqual(['pages.main.overview.none.tag', 'x', 'y']);
  });

  it('puts the rows after the twelfth together', async () => {
    show(Array.from({ length: 20 }, (_, i) => torrent(`h${i}`, { category: `c${i}` })));
    await open('tab-distribution');
    expect(fixture.nativeElement.querySelectorAll('.bb-bar')).toHaveLength(13);
  });

  it('asks for the files when their tab opens, once for shared files', async () => {
    show([
      torrent('a', { content_path: '/downloads/x', size: 1 }),
      torrent('b', { content_path: '/downloads/x' }),
      torrent('c'),
    ]);
    expect(files).not.toHaveBeenCalled();
    await open('tab-files');
    expect(files.mock.calls.map((call) => call[1])).toEqual(['b', 'c']);
    expect(get('progress')).toBeNull();
    expect(fixture.nativeElement.querySelector('.bb-pie__total').textContent).toContain('2 KB');
    expect(fixture.nativeElement.querySelector('.bb-pie__icon svg').dataset.icon).toBe(
      'file-video',
    );

    await open('measure-count');
    expect(fixture.nativeElement.querySelector('.bb-pie__total').textContent.trim()).toBe('2');
    await open('tab-general');
    await open('tab-files');
    expect(files).toHaveBeenCalledTimes(2);
  });

  it('shows the progress while files are missing, and a retry after an error', async () => {
    files.mockReturnValue(new Promise(() => {}));
    show([torrent('a'), torrent('b')]);
    await open('tab-files');
    expect(get('progress')).not.toBeNull();

    files.mockRejectedValueOnce(new Error('no connection'));
    show([torrent('a')]);
    await open('tab-files');
    expect(text('error')).toContain('no connection');
    files.mockResolvedValue([]);
    get('error')!.querySelector('button')!.click();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(get('error')).toBeNull();
    expect(get('no-files')).not.toBeNull();
  });
});
