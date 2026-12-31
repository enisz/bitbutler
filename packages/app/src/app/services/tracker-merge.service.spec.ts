import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalLauncherService } from './modal-launcher.service';
import { QbService } from './qb.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';
import { TrackerMergeService } from './tracker-merge.service';

describe('TrackerMergeService', () => {
  const quiet = { suppressErrors: true };
  const OLD = 'https://a.example/old';
  const NEW = 'https://a.example/new';
  const torrents = { trackers: vi.fn(), addTrackers: vi.fn(), editTracker: vi.fn() };
  const launcher = { open: vi.fn() };
  const toast = { danger: vi.fn() };
  const serverId = signal<string | null>('srv');
  let service: TrackerMergeService;

  const answers = (result: Promise<unknown>) => launcher.open.mockReturnValue({ result });

  beforeEach(() => {
    vi.resetAllMocks();
    serverId.set('srv');
    torrents.trackers.mockResolvedValue([
      { url: '** [DHT] **', tier: -1 },
      { url: OLD, tier: 0 },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: QbService, useValue: { torrents } },
        { provide: ServerStoreService, useValue: { currentServerId: serverId } },
        { provide: ModalLauncherService, useValue: launcher },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(TrackerMergeService);
  });

  it('finds nothing when the torrent has every tracker of the file', async () => {
    expect(await service.find('h', { trackers: [OLD] })).toBeNull();
  });

  it('asks the server nothing for a file without trackers', async () => {
    expect(await service.find('h', { trackers: [] })).toBeNull();
    expect(torrents.trackers).not.toHaveBeenCalled();
  });

  it('adds to a public torrent without a question, in a new tier', async () => {
    const merge = await service.find('h', { trackers: [OLD, NEW] });
    expect(await service.apply(merge!)).toBe(true);
    expect(launcher.open).not.toHaveBeenCalled();
    expect(torrents.addTrackers).toHaveBeenCalledWith('srv', 'h', ['', NEW], quiet);
    expect(torrents.editTracker).not.toHaveBeenCalled();
  });

  it('replaces in a private torrent after a yes', async () => {
    answers(Promise.resolve(true));
    const merge = await service.find('h', { trackers: [NEW], isPrivate: true });
    expect(await service.apply(merge!)).toBe(true);
    expect(torrents.editTracker).toHaveBeenCalledWith('srv', 'h', OLD, NEW, quiet);
    expect(torrents.addTrackers).not.toHaveBeenCalled();
  });

  it.each([
    ['a no', () => Promise.resolve(false)],
    ['a dismissed dialog', () => Promise.reject(new Error('dismissed'))],
  ])('changes nothing in a private torrent after %s', async (_name, result) => {
    answers(result());
    const merge = await service.find('h', { trackers: [NEW], isPrivate: true });
    expect(await service.apply(merge!)).toBe(false);
    expect(torrents.editTracker).not.toHaveBeenCalled();
  });

  it('changes the server on which it was found, also when another is open by then', async () => {
    const merge = await service.find('h', { trackers: [NEW] });
    serverId.set('other');
    await service.apply(merge!);
    expect(torrents.addTrackers.mock.calls[0][0]).toBe('srv');
  });

  it('asks the server of the file when it names one', async () => {
    const merge = await service.find('h', { trackers: [NEW], serverId: 'job' });
    expect(torrents.trackers.mock.calls[0][0]).toBe('job');
    expect(merge!.serverId).toBe('job');
  });

  it('reports a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    torrents.addTrackers.mockRejectedValue(new Error('<b>no</b>'));
    const merge = await service.find('h', { trackers: [NEW] });
    expect(await service.apply(merge!)).toBe(false);
    expect(toast.danger).toHaveBeenCalledWith(
      '&lt;b&gt;no&lt;/b&gt;',
      'services.tracker-merge.failed-title',
    );
  });
});
