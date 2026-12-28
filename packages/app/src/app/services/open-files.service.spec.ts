import { TestBed } from '@angular/core/testing';
import type { TorrentDraft } from '@bitbutler/shared';
import { TranslateModule } from '@ngx-translate/core';
import { OpenFilesService, PendingAddTorrent } from './open-files.service';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';

const makeDraft = (path: string, hash = ''): any => ({
  originalPath: path,
  originalName: null,
  torrent: { infoHashV1: hash, infoHashV2: '' },
});

describe('OpenFilesService', () => {
  let service: OpenFilesService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [OpenFilesService],
    });
    service = TestBed.inject(OpenFilesService);
  });

  it('should start with empty pending', () => {
    expect(service.pending()).toEqual([]);
  });

  it('should start with empty pendingDrafts', () => {
    expect(service.pendingDrafts()).toEqual([]);
  });

  it('should drain drafts and clear the signal', () => {
    const draft: PendingAddTorrent = {
      draft: makeDraft('/a/b.torrent'),
      selected: { name: 'b.torrent', path: '/a/b.torrent' },
    };
    service.pendingDrafts.set([draft]);

    const drained = service.drainDrafts();
    expect(drained).toHaveLength(1);
    expect(service.pendingDrafts()).toHaveLength(0);
  });

  it('should consume the first draft from pendingDrafts', () => {
    const d1: PendingAddTorrent = {
      draft: makeDraft('/a/1.torrent'),
      selected: { name: '1.torrent', path: '/a/1.torrent' },
    };
    const d2: PendingAddTorrent = {
      draft: makeDraft('/a/2.torrent'),
      selected: { name: '2.torrent', path: '/a/2.torrent' },
    };
    service.pendingDrafts.set([d1, d2]);

    service.consumeCurrentDraft();
    expect(service.pendingDrafts()).toHaveLength(1);
    expect(service.pendingDrafts()[0].selected.name).toBe('2.torrent');
  });

  it('should not throw when consuming from empty pendingDrafts', () => {
    expect(() => service.consumeCurrentDraft()).not.toThrow();
  });

  it('should start listening to window events on start()', () => {
    const spy = vi.spyOn(window.bitbutler.window, 'onOpenFiles').mockReturnValue(() => {});
    vi.spyOn(window.bitbutler.window, 'onTorrentDrafts').mockReturnValue(() => {});
    service.start();
    expect(spy).toHaveBeenCalled();
  });

  it('should not register listeners twice when start() called twice', () => {
    const spy = vi.spyOn(window.bitbutler.window, 'onOpenFiles').mockReturnValue(() => {});
    vi.spyOn(window.bitbutler.window, 'onTorrentDrafts').mockReturnValue(() => {});
    service.start();
    service.start();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('should stop listeners on stop()', () => {
    const unsub = vi.fn();
    vi.spyOn(window.bitbutler.window, 'onOpenFiles').mockReturnValue(unsub);
    vi.spyOn(window.bitbutler.window, 'onTorrentDrafts').mockReturnValue(() => {});
    service.start();
    service.stop();
    expect(unsub).toHaveBeenCalled();
  });

  describe('what another app opened', () => {
    let onDrafts!: (drafts: TorrentDraft[]) => void;
    let onLinks!: (links: string[]) => void;
    let toast: ReturnType<typeof vi.spyOn>;
    let capable: boolean;

    beforeEach(() => {
      capable = false;
      vi.spyOn(window.bitbutler.window, 'onTorrentDrafts').mockImplementation((callback) => {
        onDrafts = callback;
        return () => {};
      });
      vi.spyOn(window.bitbutler.window, 'onOpenLinks').mockImplementation((callback) => {
        onLinks = callback;
        return () => {};
      });
      vi.spyOn(TestBed.inject(PlatformService), 'can').mockImplementation(() => capable);
      toast = vi
        .spyOn(TestBed.inject(ToastService), 'showText')
        .mockReturnValue(undefined as never);
      service.start();
    });

    it('collects links until they are taken, each one once', () => {
      onLinks(['magnet:?a']);
      onLinks(['magnet:?a', 'magnet:?b']);
      expect(service.pendingLinks()).toEqual(['magnet:?a', 'magnet:?b']);
      expect(service.takeLinks()).toEqual(['magnet:?a', 'magnet:?b']);
      expect(service.pendingLinks()).toEqual([]);
    });

    it('reports a file that cannot be added on a phone', () => {
      onDrafts([
        {
          source: 'renderer',
          receivedAt: 1,
          originalPath: 'opened/1/a.torrent',
          originalName: 'a.torrent',
          error: { message: 'Broken.' },
        },
      ]);
      expect(toast).toHaveBeenCalledWith('"a.torrent": Broken.', {
        type: 'danger',
        title: 'services.open-files.failed-title',
      });
      expect(service.pendingDrafts()).toEqual([]);
    });

    it('explains a shared text without a link', () => {
      onDrafts([{ source: 'renderer', receivedAt: 1, error: { message: 'x', code: 'NO_LINK' } }]);
      expect(toast).toHaveBeenCalledWith(
        'services.open-files.no-link',
        expect.objectContaining({ type: 'danger' }),
      );
    });

    it('leaves a broken file to the dialog on the desktop', () => {
      capable = true;
      onDrafts([{ ...makeDraft('/a.torrent'), error: { message: 'Broken.' } }]);
      expect(toast).not.toHaveBeenCalled();
      expect(service.pendingDrafts()).toHaveLength(1);
    });
  });
});
