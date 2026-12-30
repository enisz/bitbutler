import { TestBed } from '@angular/core/testing';
import { QbLogPeerEntry } from '../../../models/qbittorrent.model';
import { QbService } from '../../../services/qb.service';
import { LOG_POLL_MS } from './log-data.service';
import { PeerLogDataService } from './peer-log-data.service';

/** How a log is followed is tested with the general log. */
describe('PeerLogDataService', () => {
  const entry = (id: number, ip: string): QbLogPeerEntry => ({
    id,
    ip,
    timestamp: 1000,
    blocked: true,
    reason: 'IP filter',
  });
  let log: QbLogPeerEntry[];
  const peers = vi.fn(async (_id: string, options?: { last_known_id?: number }) =>
    log.filter((e) => e.id > (options?.last_known_id ?? -1)),
  );
  let service: PeerLogDataService;

  beforeEach(() => {
    vi.useFakeTimers();
    log = [entry(0, '192.0.2.1'), entry(1, '192.0.2.2')];
    TestBed.configureTestingModule({
      providers: [PeerLogDataService, { provide: QbService, useValue: { log: { peers } } }],
    });
    service = TestBed.inject(PeerLogDataService);
  });

  afterEach(() => {
    service.stop();
    vi.useRealTimers();
  });

  it('follows the peer log, and loads it anew after qBittorrent was restarted', async () => {
    const ips = () => service.entries().map((e) => e.ip);
    service.start('a');
    await vi.advanceTimersByTimeAsync(0);
    expect(peers).toHaveBeenLastCalledWith('a', undefined, { suppressErrors: true });
    expect(ips()).toEqual(['192.0.2.2', '192.0.2.1']);

    // The same ids and times, but other peers.
    log = [entry(0, '192.0.2.8'), entry(1, '192.0.2.9')];
    await vi.advanceTimersByTimeAsync(LOG_POLL_MS);
    expect(ips()).toEqual(['192.0.2.9', '192.0.2.8']);

    log = [];
    await vi.advanceTimersByTimeAsync(LOG_POLL_MS);
    expect(ips()).toEqual([]);
  });
});
