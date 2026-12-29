import { TestBed } from '@angular/core/testing';
import { QbError } from '../../models/qb-error.model';
import { QbService } from '../../services/qb.service';
import { FileTypesService } from './file-types.service';

interface Request {
  hash: string;
  resolve: (files: object[]) => void;
  reject: (error: unknown) => void;
}

describe('FileTypesService', () => {
  let requests: Request[];
  let service: FileTypesService;

  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const answer = async (request: Request, size = 10) => {
    request.resolve([{ name: `${request.hash}.mkv`, size, priority: 1 }]);
    await settle();
  };
  const hashes = (count: number) => Array.from({ length: count }, (_, i) => `h${i}`);

  beforeEach(() => {
    requests = [];
    const files = vi.fn(
      (_server: string, hash: string) =>
        new Promise<object[]>((resolve, reject) => requests.push({ hash, resolve, reject })),
    );
    TestBed.configureTestingModule({
      providers: [FileTypesService, { provide: QbService, useValue: { torrents: { files } } }],
    });
    service = TestBed.inject(FileTypesService);
  });

  it('asks for four torrents at a time, in order, and shows the totals so far', async () => {
    service.start('s', hashes(6));
    expect(requests.map((r) => r.hash)).toEqual(['h0', 'h1', 'h2', 'h3']);
    expect(service.status()).toBe('loading');

    await answer(requests[1]);
    expect(requests.map((r) => r.hash)).toEqual(['h0', 'h1', 'h2', 'h3', 'h4']);
    expect(service.done()).toBe(1);
    expect(service.totals().video).toEqual({ size: 10, count: 1 });

    for (const i of [0, 2, 3, 4, 5]) await answer(requests[i]);
    expect(service.status()).toBe('ready');
    expect(service.percent()).toBe(100);
    expect(service.totals().video).toEqual({ size: 60, count: 6 });
  });

  it('sends nothing more once the dialog is closed', async () => {
    service.start('s', hashes(20));
    TestBed.resetTestingModule();
    for (const request of [...requests]) await answer(request);
    expect(requests).toHaveLength(4);
    expect(service.done()).toBe(0);
  });

  it('starts only once', async () => {
    service.start('s', hashes(1));
    service.start('s', hashes(1));
    await answer(requests[0]);
    service.start('s', hashes(1));
    expect(requests).toHaveLength(1);
  });

  it('skips a torrent that is gone', async () => {
    service.start('s', hashes(2));
    requests[0].reject(new QbError('NOT_FOUND', 'gone'));
    await answer(requests[1]);
    expect(service.status()).toBe('ready');
    expect(service.done()).toBe(2);
    expect(service.totals().video.count).toBe(1);
  });

  it('stops at an error, and retry asks only for the missing ones', async () => {
    service.start('s', hashes(6));
    requests[0].reject(new QbError('UNREACHABLE', 'no connection'));
    await settle();
    for (const i of [1, 2, 3]) await answer(requests[i]);
    expect(requests).toHaveLength(4);
    expect(service.status()).toBe('error');
    expect(service.error()).toBe('no connection');
    expect(service.done()).toBe(3);

    service.retry();
    expect(requests.slice(4).map((r) => r.hash)).toEqual(['h0', 'h4', 'h5']);
    for (const request of requests.slice(4)) await answer(request);
    expect(service.status()).toBe('ready');
    expect(service.totals().video.count).toBe(6);
  });

  it('is ready at once without torrents', async () => {
    service.start('s', []);
    await settle();
    expect(service.status()).toBe('ready');
    expect(service.percent()).toBe(0);
  });
});
