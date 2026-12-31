import { Injectable, inject } from '@angular/core';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons';
import type { RssFeed, RssWatch } from '../models/rss.model';
import { escapeHtml } from '../utils/escape-html';
import { setModalInput } from '../utils/modal-input';
import { ConfirmService } from './confirm.service';
import { ModalLauncherService } from './modal-launcher.service';
import { RssStoreService } from './rss-store.service';

/** The dialogs of the RSS view, for its sidebar and its list. */
@Injectable({ providedIn: 'root' })
export class RssActionsService {
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly confirmService = inject(ConfirmService);
  private readonly store = inject(RssStoreService);

  /** Without a feed a new one is added. */
  public async editFeed(feed: RssFeed | null = null): Promise<void> {
    const { RssFeedEditor } = await import('../modals/rss-feed-editor/rss-feed-editor');
    const ref = this.modalLauncher.open(RssFeedEditor, { kind: 'dialog' });
    setModalInput(ref, 'feed', feed);
    ref.result.catch(() => {});
  }

  /** Without a watch a new one is started, with these words and, if given, for one feed only. */
  public async editWatch(
    watch: RssWatch | null = null,
    words = '',
    feed: RssFeed | null = null,
  ): Promise<void> {
    const { RssWatchEditor } = await import('../modals/rss-watch-editor/rss-watch-editor');
    const ref = this.modalLauncher.open(RssWatchEditor, { kind: 'form' });
    setModalInput(ref, 'watch', watch);
    setModalInput(ref, 'words', words);
    setModalInput(ref, 'feed', feed);
    ref.result.catch(() => {});
  }

  public async removeFeed(feed: RssFeed): Promise<void> {
    if (await this.confirmRemoval('remove-feed', feed.name)) await this.store.removeFeed(feed);
  }

  public async removeWatch(watch: RssWatch): Promise<void> {
    if (await this.confirmRemoval('remove-watch', watch.name)) await this.store.removeWatch(watch);
  }

  // The confirmation shows its message as HTML.
  private confirmRemoval(what: string, name: string): Promise<boolean> {
    return this.confirmService.confirm(
      `pages.main.rss.confirm.${what}.title`,
      { text: `pages.main.rss.confirm.${what}.message`, data: { name: escapeHtml(name) } },
      'general.button.delete',
      'general.button.cancel',
      'md',
      faTrashCan,
    );
  }
}
