import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BbFileTree, FileTreeChange } from '../../../components/bb-file-tree/bb-file-tree';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { TorrentDetailsActionsService } from '../torrent-details-actions.service';
import { TorrentDetailsDataService } from '../torrent-details-data.service';
import { TorrentDetailTabComponent } from '../torrent-details.interface';

@Component({
  selector: 'app-content',
  standalone: true,
  imports: [BbFileTree, BbSpinner, TranslatePipe],
  templateUrl: './content.html',
  styleUrl: './content.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Content implements TorrentDetailTabComponent {
  private readonly dataService = inject(TorrentDetailsDataService);
  private readonly actionsService = inject(TorrentDetailsActionsService);

  public readonly content = this.dataService.content;
  public readonly loading = this.dataService.contentLoading;

  /** Every change in the tree is saved to the server at once. */
  public async onChanged(event: FileTreeChange): Promise<void> {
    const originalContent = this.dataService.content();
    this.dataService.setContent(event.files);
    await this.actionsService.saveFileChanges(event, originalContent);
  }
}
