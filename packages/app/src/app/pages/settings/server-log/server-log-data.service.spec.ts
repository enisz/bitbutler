import { TestBed } from '@angular/core/testing';
import { QbLogEntry } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { LOG_POLL_MS } from './log-data.service';
import { ServerLogDataService } from './server-log-data.service';

describe('ServerLogDataService', () => {
  // A stand-in for qBittorrent: it answers with what is newer than last_known_id, oldest first.
  let log: QbLogEntry[];
  const main = vi.fn();
  let service: ServerLogDataService;

  const entry = (id: number, message = `m${id}`): QbLogEntry => ({
    id,
    message,
    timestamp: 1000 + id,
    type: 1,
  });
  const ids = () => service.entries().map((e) => e.id);
  const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    log = [entry(0), entry(1)];
    main.mockReset();
    main.mockImplementation(async (_id: string, options?: { last_known_id?: number }) =>
      log.filter((e) => e.id > (options?.last_known_id ?? -1)),
    );
    TestBed.configureTestingModule({
      providers: [ServerLogDataService, { provide: QbService, useValue: { log: { main } } }],
    });
    service = TestBed.inject(ServerLogDataService);
  });

  afterEach(() => {
    service.stop();
    vi.useRealTimers();
  });

  it('loads the log, newest first, without error toasts', async () => {
    service.start('a');
    expect(service.status()).toBe('loading');
    await advance(0);
    expect(service.status()).toBe('ready');
    expect(ids()).toEqual([1, 0]);
    expect(main).toHaveBeenCalledWith('a', undefined, { suppressErrors: true });
  });

  it('adds only the new entries and leaves the list alone when there are none', async () => {
    service.start('a');
    await advance(0);
    const before = service.entries();
    await advance(LOG_POLL_MS);
    expect(service.entries()).toBe(before);

    log.push(entry(2));
    await advance(LOG_POLL_MS);
    expect(main).toHaveBeenLastCalledWith('a', { last_known_id: 0 }, { suppressErrors: true });
    expect(ids()).toEqual([2, 1, 0]);
  });

  it('loads everything again after qBittorrent was restarted', async () => {
    service.start('a');
    await advance(0);
    log = [entry(0, 'started again')];
    await advance(LOG_POLL_MS);
    expect(service.entries().map((e) => e.message)).toEqual(['started again']);
  });

  it('stops asking when stopped, and keeps the list for the next start', async () => {
    service.start('a');
    await advance(0);
    service.stop();
    main.mockClear();
    await advance(3 * LOG_POLL_MS);
    expect(main).not.toHaveBeenCalled();

    service.start('a');
    expect(ids()).toEqual([1, 0]);
    expect(service.status()).toBe('ready');
  });

  it('drops the list and a late answer of the previous server', async () => {
    let answer!: (entries: QbLogEntry[]) => void;
    main.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    service.start('a');
    log = [entry(7)];
    service.start('b');
    await advance(0);
    answer([entry(99)]);
    await advance(0);
    expect(ids()).toEqual([7]);
  });

  it('shows an error only when nothing was loaded, and recovers', async () => {
    main.mockRejectedValueOnce(new Error('offline'));
    service.start('a');
    await advance(0);
    expect(service.status()).toBe('error');

    service.retry();
    expect(service.status()).toBe('loading');
    await advance(0);
    expect(service.status()).toBe('ready');

    main.mockRejectedValueOnce(new Error('offline'));
    await advance(LOG_POLL_MS);
    expect(service.status()).toBe('ready');
    expect(ids()).toEqual([1, 0]);
  });

  it('loads the whole log again on request, reporting errors, and keeps following it', async () => {
    service.start('a');
    await advance(0);
    log = [entry(0, 'other'), entry(1, 'other')];
    const done = service.refresh();
    expect(service.refreshing()).toBe(true);
    await done;
    expect(main).toHaveBeenLastCalledWith('a', undefined, { suppressErrors: false });
    expect(service.refreshing()).toBe(false);
    expect(service.entries().map((e) => e.message)).toEqual(['other', 'other']);

    main.mockClear();
    await advance(LOG_POLL_MS);
    expect(main).toHaveBeenCalledOnce();
  });

  it('keeps the list when a refresh fails', async () => {
    service.start('a');
    await advance(0);
    main.mockRejectedValueOnce(new Error('offline'));
    await service.refresh();
    expect(service.refreshing()).toBe(false);
    expect(service.status()).toBe('ready');
    expect(ids()).toEqual([1, 0]);
  });
});
