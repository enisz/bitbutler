import {
  IconDefinition,
  faArrowDown,
  faArrowDownUpAcrossLine,
  faBullhorn,
  faEllipsis,
  faFolder,
  faFolderOpen,
  faFolderTree,
  faForwardFast,
  faPause,
  faPenToSquare,
  faPlay,
  faRotate,
  faShare,
  faTags,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { BbAction, BbActionGroup } from '../../components/bb-action-bar/bb-action-bar.model';
import { TorrentDetailsActionsService } from './torrent-details-actions.service';

export interface DetailsFooterAction {
  id: string;
  labelKey: string;
  icon: IconDefinition;
  disabled: boolean;
  titleKey?: string;
  run: () => void;
}

export interface DetailsFooterGroup {
  id: 'control' | 'files' | 'manage' | 'transfer' | 'maintenance';
  labelKey: string;
  icon: IconDefinition;
  actions: DetailsFooterAction[];
}

const G = 'components.modals.torrent-details.general.';

export function buildDetailsFooterGroups(
  actions: TorrentDetailsActionsService,
  hasLocalPath: boolean,
  singleFile = false,
  /** False where the device has no file manager to open (mobile). */
  canOpenLocal = true,
): DetailsFooterGroup[] {
  const action = (
    id: string,
    labelKey: string,
    icon: IconDefinition,
    run: () => void,
    disabled = false,
    titleKey?: string,
  ): DetailsFooterAction => ({ id, labelKey, icon, disabled, titleKey, run });

  return [
    {
      id: 'control',
      labelKey: `${G}footer.control`,
      icon: faPlay,
      actions: [
        action('resume', `${G}resume`, faPlay, () => actions.resume()),
        action('pause', `${G}pause`, faPause, () => actions.pause()),
        action('force-resume', `${G}force-resume`, faForwardFast, () => actions.forceResume()),
      ],
    },
    {
      id: 'files',
      labelKey: `${G}footer.files`,
      icon: faFolderOpen,
      actions: [
        ...(canOpenLocal
          ? [
              action(
                'open-path',
                singleFile ? `${G}show-file` : `${G}open-destination`,
                faFolderOpen,
                () => actions.openPath(),
                !hasLocalPath,
                hasLocalPath ? undefined : `${G}tooltip.open-destination-unresolved`,
              ),
            ]
          : []),
        action('set-save-path', `${G}set-save-path`, faFolder, () => actions.setSavePath()),
        action('set-download-path', `${G}set-download-path`, faFolder, () =>
          actions.setDownloadPath(),
        ),
        action('export-torrent-file', `${G}footer.export-torrent-file`, faArrowDown, () =>
          actions.exportTorrentFile(),
        ),
      ],
    },
    {
      id: 'manage',
      labelKey: 'general.button.manage',
      icon: faPenToSquare,
      actions: [
        action('rename', `${G}rename`, faPenToSquare, () => actions.rename()),
        action('change-category', `${G}change-category`, faFolderTree, () =>
          actions.changeCategory(),
        ),
        action('change-tags', `${G}change-tags`, faTags, () => actions.changeTags()),
      ],
    },
    {
      id: 'transfer',
      labelKey: `${G}footer.transfer`,
      icon: faArrowDownUpAcrossLine,
      actions: [
        action('transfer-limits', `${G}footer.transfer-limits`, faArrowDownUpAcrossLine, () =>
          actions.openTransferLimitsModal(),
        ),
        action('share-limits', `${G}edit-share-limits`, faShare, () =>
          actions.openShareLimitsModal(),
        ),
      ],
    },
    {
      id: 'maintenance',
      labelKey: `${G}footer.maintenance`,
      icon: faRotate,
      actions: [
        action('force-recheck', `${G}footer.force-recheck`, faRotate, () => actions.forceRecheck()),
        action('force-reannounce', `${G}force-reannounce`, faBullhorn, () =>
          actions.forceReannounce(),
        ),
      ],
    },
  ];
}

const toSection = ({ id, actions }: DetailsFooterGroup, labelKey?: string): BbActionGroup => ({
  id,
  labelKey,
  actions,
});

const deleteAction = (onDelete: () => void): BbAction => ({
  id: 'delete',
  labelKey: `${G}delete`,
  icon: faTrashCan,
  danger: true,
  run: onDelete,
});

/** Tablet and desktop footer: one button with a menu per group, then Delete. */
export function toDesktopActions(
  groups: DetailsFooterGroup[],
  onDelete: () => void,
  onClose: () => void,
): BbAction[] {
  return [
    ...groups.map((group) => ({
      id: group.id,
      labelKey: group.labelKey,
      icon: group.icon,
      groups: [toSection(group)],
    })),
    deleteAction(onDelete),
    {
      id: 'close',
      labelKey: 'general.button.close',
      icon: faXmark,
      separated: true,
      run: onClose,
    },
  ];
}

/** Phone footer: Start, Stop and Delete, with every group as a section of More. */
export function toPhoneActions(groups: DetailsFooterGroup[], onDelete: () => void): BbAction[] {
  const all = groups.flatMap((group) => group.actions);
  const find = (id: string): BbAction => all.find((action) => action.id === id)!;
  // Four buttons share a phone's width, so they get one-word labels.
  return [
    { ...find('resume'), labelKey: 'pages.main.selection.start' },
    { ...find('pause'), labelKey: 'pages.main.selection.stop' },
    { ...deleteAction(onDelete), labelKey: 'general.button.delete' },
    {
      id: 'more',
      labelKey: 'general.button.more',
      icon: faEllipsis,
      groups: groups.map((group) => toSection(group, group.labelKey)),
    },
  ];
}
