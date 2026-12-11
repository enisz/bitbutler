import { TorrentDetailsActionsService } from './torrent-details-actions.service';
import { buildDetailsFooterGroups } from './torrent-details-footer.model';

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
});
