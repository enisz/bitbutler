import type { SelectedTorrentInput, TorrentDraft } from '@bitbutler/shared';
import { SettingsPaneId } from '../pages/settings/settings.interface';
import { AddTorrentMode } from './add-torrent.model';
import { Torrent } from './torrent.model';

export type { SelectedTorrentInput };

export type LimitTargetType = 'global' | 'torrent';

export type UiCommand =
  | { type: 'UI_SERVER_EDITOR_OPEN'; id?: string }
  | { type: 'UI_TORRENT_DELETE_REQUEST'; defaultRemoveFiles?: boolean; hashes?: string[] }
  | { type: 'UI_OPEN_SETTINGS'; pane?: SettingsPaneId }
  | { type: 'UI_OPEN_LOGS_FOLDER' }
  | { type: 'UI_PICK_CONFIGURATION_IMPORT' }
  | { type: 'UI_OPEN_TORRENT_DETAILS'; hash: string; focusNote?: boolean }
  | { type: 'UI_OPEN_TORRENT_PROPERTIES'; hashes: string[] }
  | {
      type: 'UI_ADD_TORRENT';
      /** File when left out. */
      mode?: AddTorrentMode;
      /** For the link mode; what the system opened when left out. */
      links?: string[];
      draft?: TorrentDraft;
      selected?: SelectedTorrentInput;
    }
  | { type: 'UI_OPEN_ABOUT' }
  | { type: 'UI_SET_SAVE_PATH'; torrent: Torrent; hashes?: string[] }
  | { type: 'UI_SET_DOWNLOAD_PATH'; torrent: Torrent; hashes?: string[] }
  | { type: 'UI_RENAME_TORRENT'; torrent: Torrent }
  | { type: 'UI_LIMIT_TRANSFER'; target: LimitTargetType; hashes?: string[] }
  | { type: 'UI_LIMIT_SHARE'; target?: LimitTargetType; hashes?: string[] }
  | { type: 'UI_SET_TORRENT_TAGS'; torrent: Torrent; hashes?: string[] }
  | { type: 'UI_SET_TORRENT_CATEGORY'; torrent: Torrent; hashes?: string[] }
  | { type: 'UI_OPEN_DESTINATION'; remotePath: string | null; hash: string }
  | { type: 'UI_RENAME_FILES'; hash: string }
  | { type: 'UI_TORRENT_PIN_TOP' }
  | { type: 'UI_TORRENT_PIN_BOTTOM' }
  | { type: 'UI_TORRENT_UNPIN' }
  | { type: 'UI_MANAGE_TAGS' }
  | { type: 'UI_MANAGE_CATEGORIES' }
  | { type: 'UI_MANAGE_SERVERS' }
  | { type: 'UI_SERVER_SWITCH'; id: string }
  | { type: 'UI_EXPORT_TORRENTS'; savedFilterId?: string }
  | { type: 'UI_IMPORT_TORRENTS'; bbePath?: string }
  | { type: 'UI_EXPORT_CONFIGURATION' }
  | { type: 'UI_IMPORT_CONFIGURATION'; bbcPath: string; serversOnly?: boolean }
  /** Selects the torrent and scrolls to it, if the list shows it; filters are left alone. */
  | { type: 'UI_SCROLL_TO_TORRENT'; hash: string }
  | { type: 'UI_DISCONNECT' }
  | { type: 'UI_VIEW_SELECT'; viewId: string }
  | { type: 'UI_QUIT' };

export type TorrentCommand =
  | { type: 'TORRENT_DELETE_CONFIRM'; removeFiles: boolean; hashes?: string[] }
  | { type: 'TORRENT_DELETED'; hash: string }
  | { type: 'TORRENT_PAUSE' }
  | { type: 'TORRENT_RESUME' }
  | { type: 'TORRENT_RESUME_ALL' }
  | { type: 'TORRENT_PAUSE_ALL' }
  | { type: 'TORRENT_RECHECK' }
  | { type: 'TORRENT_REANNOUNCE' }
  | { type: 'TORRENT_FORCE_RESUME' }
  | { type: 'TORRENT_SUPER_SEEDING'; status: boolean }
  | { type: 'TORRENT_AUTO_TMM'; status: boolean }
  | { type: 'QUEUE_MOVE_TOP' }
  | { type: 'QUEUE_MOVE_UP' }
  | { type: 'QUEUE_MOVE_DOWN' }
  | { type: 'QUEUE_MOVE_BOTTOM' }
  | { type: 'TORRENT_TOGGLE_SEQUENTIAL_DOWNLOAD' }
  | { type: 'TORRENT_TOGGLE_FIRST_LAST_PIECE_PRIO' };

export type MenuCommand = { type: 'MENU_FILE_LOGOUT' };

export type ServerCommand =
  | { type: 'SERVER_ADDED'; id: string }
  | { type: 'SERVER_DELETED'; ids: string[] }
  | { type: 'SERVER_UPDATED'; id: string };

export type TagCommand =
  | { type: 'TAG_ADDED'; names: string[] }
  | { type: 'TAG_DELETED'; names: string[] }
  | { type: 'TAG_CLEARED'; names: string[] };

export type CategoryCommand =
  | { type: 'CATEGORY_ADDED'; name: string; savePath: string }
  | { type: 'CATEGORY_UPDATED'; name: string; savePath: string }
  | { type: 'CATEGORY_DELETED'; names: string[] }
  | { type: 'CATEGORY_CLEARED'; names: string[] };

export type TransferLimitCommand = { type: 'TRANSFER_LIMIT_ALTERNATIVE_TOGGLE' };

export type UpdateCommand = {
  type: 'UPDATE_CHECK_FOR_UPDATE';
  trigger: 'automatic' | 'manual';
};

export type AppCommand =
  | UiCommand
  | TorrentCommand
  | MenuCommand
  | TransferLimitCommand
  | ServerCommand
  | TagCommand
  | CategoryCommand
  | UpdateCommand;
