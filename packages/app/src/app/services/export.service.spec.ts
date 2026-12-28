import { TestBed } from '@angular/core/testing';
import type { ImportDoneEvent } from '@bitbutler/shared';
import { ExportService } from './export.service';
import { ToastService } from './toast.service';

describe('ExportService', () => {
  let service: ExportService;
  let onImportProgressCb: (e: {
    current: number;
    total: number;
    name: string;
    hash: string;
    success: boolean;
  }) => void;
  let onImportDoneCb: (e: ImportDoneEvent) => void;

  beforeEach(() => {
    (window as any).bitbutler.export.onImportProgress = (cb: typeof onImportProgressCb) => {
      onImportProgressCb = cb;
      return () => {};
    };
    (window as any).bitbutler.export.onImportDone = (cb: typeof onImportDoneCb) => {
      onImportDoneCb = cb;
      return () => {};
    };

    TestBed.configureTestingModule({});
    service = TestBed.inject(ExportService);
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  it('should start with idle export phase', () => {
    expect(service.exportPhase()).toBe('idle');
  });

  it('should start with idle import phase', () => {
    expect(service.importPhase()).toBe('idle');
  });

  it('resetExport sets phase back to idle', () => {
    service.resetExport();
    expect(service.exportPhase()).toBe('idle');
  });

  it('resetImport sets phase back to idle', () => {
    service.resetImport();
    expect(service.importPhase()).toBe('idle');
  });

  it('maps import progress events onto current/total/name and records per-hash results', () => {
    service.startImport(5);
    onImportProgressCb({ current: 2, total: 5, name: 'Foo', hash: 'AAA', success: true });
    const state = service.importState();
    expect(state.phase).toBe('running');
    expect(state.current).toBe(2);
    expect(state.total).toBe(5);
    expect(state.name).toBe('Foo');
    expect(state.results.get('aaa')).toBe('imported');
  });

  it('records a failed result for a failed progress event', () => {
    service.startImport(1);
    onImportProgressCb({ current: 1, total: 1, name: 'Bar', hash: 'BBB', success: false });
    expect(service.importState().results.get('bbb')).toBe('failed');
  });

  it('setImportLoading clears previous results', () => {
    service.startImport(1);
    onImportProgressCb({ current: 1, total: 1, name: 'Foo', hash: 'aaa', success: true });
    service.setImportLoading();
    expect(service.importState().results.size).toBe(0);
  });

  it('resetImport clears previous results', () => {
    service.startImport(1);
    onImportProgressCb({ current: 1, total: 1, name: 'Foo', hash: 'aaa', success: true });
    service.resetImport();
    expect(service.importState().results.size).toBe(0);
  });

  it('maps the import done event to failed and alreadyExisted', () => {
    service.startImport(3);
    onImportDoneCb({ total: 3, failed: 1, alreadyExisted: 2, partial: {} });
    const state = service.importState();
    expect(state.phase).toBe('done');
    expect(state.current).toBe(3);
    expect(state.failed).toBe(1);
    expect(state.alreadyExisted).toBe(2);
  });

  // An import that left settings behind must not pass for a full success.
  describe('settings that did not come back', () => {
    it('keeps them per torrent and warns instead of reporting success', () => {
      const toast = TestBed.inject(ToastService);
      const success = vi.spyOn(toast, 'success');
      const show = vi.spyOn(toast, 'showHtml');
      const openLogs = vi.spyOn((window as any).bitbutler.electron, 'openLogsFolder');
      service.startImport(3);
      show.mockClear();

      onImportDoneCb({
        total: 3,
        failed: 0,
        alreadyExisted: 0,
        partial: {
          aaa: [{ setting: 'save_path', message: 'Cannot make save path' }],
          bbb: [{ setting: 'start', message: 'boom' }],
        },
      });

      expect(service.importState().partial).toEqual(
        new Map([
          ['aaa', [{ setting: 'save_path', message: 'Cannot make save path' }]],
          ['bbb', [{ setting: 'start', message: 'boom' }]],
        ]),
      );
      expect(success).not.toHaveBeenCalled();
      expect(show).toHaveBeenCalledWith(
        'components.modals.import-torrents.toast.partial-message',
        expect.objectContaining({
          type: 'warning',
          title: 'components.modals.import-torrents.toast.partial-title',
        }),
      );

      // The details are in the log: the toast opens its folder.
      const [action] = show.mock.calls[0][1]!.actions!;
      expect(action.label).toBe('components.modals.import-torrents.report.open-log');
      action.onClick();
      expect(openLogs).toHaveBeenCalled();
    });

    it('reports success when every setting came back', () => {
      const success = vi.spyOn(TestBed.inject(ToastService), 'success');
      service.startImport(1);

      onImportDoneCb({ total: 1, failed: 0, alreadyExisted: 0, partial: {} });

      expect(service.importState().partial.size).toBe(0);
      expect(success).toHaveBeenCalled();
    });

    it('forgets them when a new import starts', () => {
      service.startImport(1);
      onImportDoneCb({
        total: 1,
        failed: 0,
        alreadyExisted: 0,
        partial: { aaa: [{ setting: 'tags', message: 'x' }] },
      });

      service.resetImport();

      expect(service.importState().partial.size).toBe(0);
    });
  });

  it('cancelImport resets phase to ready and calls the cancel IPC', () => {
    const cancelSpy = vi.spyOn((window as any).bitbutler.export, 'importCancel');
    service.startImport(1);
    service.cancelImport();
    expect(cancelSpy).toHaveBeenCalled();
    expect(service.importPhase()).toBe('ready');
  });

  it('cancelImport is a no-op when not running', () => {
    const cancelSpy = vi.spyOn((window as any).bitbutler.export, 'importCancel');
    service.cancelImport();
    expect(cancelSpy).toHaveBeenCalled();
    expect(service.importPhase()).toBe('idle');
  });

  it('ignores a stray import:done event that arrives after cancelImport', () => {
    service.startImport(1);
    service.cancelImport();
    onImportDoneCb({ total: 1, failed: 0, alreadyExisted: 0, partial: {} });
    expect(service.importPhase()).toBe('ready');
  });

  it('ignores a stray import:progress event once no longer running', () => {
    service.startImport(1);
    service.cancelImport();
    onImportProgressCb({ current: 1, total: 1, name: 'Foo', hash: 'aaa', success: true });
    expect(service.importState().results.size).toBe(0);
  });
});
