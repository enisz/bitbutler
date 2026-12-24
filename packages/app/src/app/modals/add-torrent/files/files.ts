import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TorrentDraft } from '@bitbutler/shared';
import {
  BbFileTree,
  FileTreeChange,
  FileTreeStats,
} from '../../../components/bb-file-tree/bb-file-tree';

@Component({
  selector: 'app-add-torrent-files',
  imports: [BbFileTree],
  templateUrl: './files.html',
  styleUrl: './files.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddTorrentFiles {
  public draft = input<TorrentDraft | null>(null);
  public changed = output<FileTreeChange>();
  public statsChange = output<FileTreeStats>();
}
