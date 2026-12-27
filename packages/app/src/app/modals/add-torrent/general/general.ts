import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { FileTreeStats } from '../../../components/bb-file-tree/bb-file-tree';
import { BbPopover } from '../../../components/bb-popover/bb-popover';
import { BbSectionCard } from '../../../components/bb-section-card/bb-section-card';
import { CategorySelect } from '../../../components/category-select/category-select';
import { BbRadio } from '../../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../../components/form-controls/bb-radio-group/bb-radio-group';
import { SavePathSelect } from '../../../components/save-path-select/save-path-select';
import { TagSelect } from '../../../components/tag-select/tag-select';
import { AutofocusDirective } from '../../../directives/autofocus';
import { ScannedTorrentEntry } from '../../../models/add-torrent-folder.model';
import { AddTorrentFormGroup } from '../../../models/add-torrent.model';
import { FilesizePipe } from '../../../pipes/filesize-pipe';
import { PlatformService } from '../../../services/platform.service';
import { QbService } from '../../../services/qb.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { AddTorrentFolderPicker } from './folder-picker/folder-picker';

@Component({
  selector: 'app-add-torrent-general',
  imports: [
    BbRadioGroup,
    BbRadio,
    BbSectionCard,
    ReactiveFormsModule,
    AutofocusDirective,
    BbPopover,
    TranslatePipe,
    CategorySelect,
    SavePathSelect,
    TagSelect,
    BbBtnContent,
    FilesizePipe,
    AddTorrentFolderPicker,
  ],
  templateUrl: './general.html',
  styleUrl: './general.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddTorrentGeneral {
  public readonly icons = { faFolderOpen };

  public form = input.required<AddTorrentFormGroup>();
  public inputMode = input.required<'file' | 'link' | 'folder'>();
  public fileStats = input<FileTreeStats | null>(null);
  public freeSpace = input<number>(0);
  public inputModeChange = output<'file' | 'link' | 'folder'>();
  public fileSelected = output<Event>();

  private readonly qbService = inject(QbService);
  public readonly localFileSystem = inject(PlatformService).can('localFileSystem');
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly categorySelect = viewChild(CategorySelect);
  private readonly folderPicker = viewChild(AddTorrentFolderPicker);

  public readonly defaultSavePath = signal<string>('');
  public readonly linkCount = signal(0);

  public readonly sizeValue = computed<number | null>(() => {
    switch (this.inputMode()) {
      case 'file':
        return this.fileStats()?.selectedSize ?? null;
      case 'folder':
        return this.folderPicker()?.selectedTotalSize() ?? null;
      case 'link':
      default:
        return null;
    }
  });

  constructor() {
    const serverId = this.serverStoreService.currentServerId();
    if (serverId) {
      this.qbService.app
        .preferences(serverId)
        .then((prefs) => {
          if (prefs.save_path) this.defaultSavePath.set(prefs.save_path);
        })
        .catch(() => {});
    }
  }

  public ensureCategoryExists(): Promise<boolean> | undefined {
    return this.categorySelect()?.ensureCategoryExists();
  }

  public getSelectedFolderEntries(): ScannedTorrentEntry[] {
    return this.folderPicker()?.selectedEntries() ?? [];
  }

  public onMagnetLinksInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    const count = value
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0).length;
    this.linkCount.set(count);
  }
}
