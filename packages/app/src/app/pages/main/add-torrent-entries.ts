import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faFileLines, faFolderOpen, faLink } from '@fortawesome/free-solid-svg-icons';
import { AddTorrentMode } from '../../models/add-torrent.model';

export interface AddTorrentEntry {
  mode: AddTorrentMode;
  label: string;
  icon: IconDefinition;
}

/** The ways to add a torrent, for the menus. A device without its own file system has no folder. */
export function addTorrentEntries(localFileSystem: boolean): AddTorrentEntry[] {
  const entries: AddTorrentEntry[] = [
    { mode: 'file', label: 'components.add-torrent.input-mode.file', icon: faFileLines },
    { mode: 'link', label: 'components.add-torrent.input-mode.link', icon: faLink },
  ];
  if (localFileSystem) {
    entries.push({
      mode: 'folder',
      label: 'components.add-torrent.input-mode.folder',
      icon: faFolderOpen,
    });
  }
  return entries;
}
