import { TorrentDetailsActionsService } from './torrent-details-actions.service';
import {
  buildDetailsFooterGroups,
  toDesktopActions,
  toPhoneActions,
} from './torrent-details-footer.model';

describe('buildDetailsFooterGroups', () => {
  const makeActions = () =>
    ({
      resume: vi.fn(),
      pause: vi.fn(),
      forceResume: vi.fn(),
      openPath: vi.fn(),
      setSavePath: vi.fn(),
      setDownloadPath: vi.fn(),
      exportTorrentFile: vi.fn(),
      rename: vi.fn(),
      changeCategory: vi.fn(),
      changeTags: vi.fn(),
      openTransferLimitsModal: vi.fn(),
      openShareLimitsModal: vi.fn(),
      forceRecheck: vi.fn(),
      forceReannounce: vi.fn(),
    }) as unknown as TorrentDetailsActionsService & Record<string, ReturnType<typeof vi.fn>>;

  it('lists the five groups in footer order', () => {
    const groups = buildDetailsFooterGroups(makeActions(), true);
    expect(groups.map((g) => g.id)).toEqual([
      'control',
      'files',
      'manage',
      'transfer',
      'maintenance',
    ]);
  });

  it('lists every action the desktop dropdowns offer', () => {
    const ids = buildDetailsFooterGroups(makeActions(), true).flatMap((g) =>
      g.actions.map((a) => a.id),
    );
    expect(ids).toEqual([
      'resume',
      'pause',
      'force-resume',
      'open-path',
      'set-save-path',
      'set-download-path',
      'export-torrent-file',
      'rename',
      'change-category',
      'change-tags',
      'transfer-limits',
      'share-limits',
      'force-recheck',
      'force-reannounce',
    ]);
  });

  it('disables open path when there is no local path', () => {
    const find = (has: boolean) =>
      buildDetailsFooterGroups(makeActions(), has)
        .flatMap((g) => g.actions)
        .find((a) => a.id === 'open-path')!;
    expect(find(false).disabled).toBe(true);
    expect(find(true).disabled).toBe(false);
  });

  it('leaves out open path where the device has no local file system', () => {
    const ids = buildDetailsFooterGroups(makeActions(), true, false, false)
      .flatMap((g) => g.actions)
      .map((a) => a.id);
    expect(ids).not.toContain('open-path');
    expect(ids).toContain('set-save-path');
  });

  it('chooses the open-path label by single file', () => {
    const label = (single: boolean) =>
      buildDetailsFooterGroups(makeActions(), true, single)
        .flatMap((g) => g.actions)
        .find((a) => a.id === 'open-path')!.labelKey;
    expect(label(true)).toBe('components.modals.torrent-details.general.show-file');
    expect(label(false)).toBe('components.modals.torrent-details.general.open-destination');
  });

  it('runs the matching actions service method', () => {
    const actions = makeActions();
    const all = buildDetailsFooterGroups(actions, true).flatMap((g) => g.actions);
    all.find((a) => a.id === 'force-recheck')!.run();
    all.find((a) => a.id === 'rename')!.run();
    expect(actions.forceRecheck).toHaveBeenCalledTimes(1);
    expect(actions.rename).toHaveBeenCalledTimes(1);
  });

  describe('toDesktopActions', () => {
    it('gives one action per group plus a danger Delete and a separated Close', () => {
      const onDelete = vi.fn();
      const onClose = vi.fn();
      const bar = toDesktopActions(
        buildDetailsFooterGroups(makeActions(), true),
        onDelete,
        onClose,
      );
      expect(bar.map((a) => a.id)).toEqual([
        'control',
        'files',
        'manage',
        'transfer',
        'maintenance',
        'delete',
        'close',
      ]);
      expect(bar[0].groups?.[0].actions.map((a) => a.id)).toEqual([
        'resume',
        'pause',
        'force-resume',
      ]);
      expect(bar.at(-2)!.danger).toBe(true);
      bar.at(-2)!.run!();
      expect(onDelete).toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(bar.at(-1)!.separated).toBe(true);
      bar.at(-1)!.run!();
      expect(onClose).toHaveBeenCalled();
    });

    it('keeps disabled flags and explains them', () => {
      const bar = toDesktopActions(
        buildDetailsFooterGroups(makeActions(), false),
        vi.fn(),
        vi.fn(),
      );
      const openPath = bar[1].groups![0].actions[0];
      expect(openPath.disabled).toBe(true);
      expect(openPath.titleKey).toBe(
        'components.modals.torrent-details.general.tooltip.open-destination-unresolved',
      );
    });
  });

  describe('toPhoneActions', () => {
    it('gives Start, Stop, Delete, More in that order', () => {
      const actions = makeActions();
      const bar = toPhoneActions(buildDetailsFooterGroups(actions, true), vi.fn());
      expect(bar.map((a) => a.id)).toEqual(['resume', 'pause', 'delete', 'more']);
      bar[0].run!();
      bar[1].run!();
      expect(actions.resume).toHaveBeenCalled();
      expect(actions.pause).toHaveBeenCalled();
    });

    it('lists every group as a section of More', () => {
      const bar = toPhoneActions(buildDetailsFooterGroups(makeActions(), true), vi.fn());
      expect(bar[3].groups!.map((g) => g.id)).toEqual([
        'control',
        'files',
        'manage',
        'transfer',
        'maintenance',
      ]);
      expect(bar[3].groups!.every((g) => !!g.labelKey)).toBe(true);
    });
  });
});
