import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faArrowUpRightFromSquare,
  faCheck,
  faDownload,
  faEye,
  faMagnifyingGlass,
  faPen,
  faPlus,
  faRotate,
  faRss,
  faTriangleExclamation,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../../components/bb-btn-content/bb-btn-content';
import { BbCallout } from '../../../components/bb-callout/bb-callout';
import { BbSpinner } from '../../../components/bb-spinner/bb-spinner';
import { BbSwitch } from '../../../components/form-controls/bb-switch/bb-switch';
import type { RssArticle } from '../../../models/rss.model';
import { CommandBusService } from '../../../services/command-bus.service';
import { DateFormatService } from '../../../services/date-format.service';
import { ElectronService } from '../../../services/electron.service';
import { MinuteClockService } from '../../../services/minute-clock.service';
import { PlatformService } from '../../../services/platform.service';
import { RssActionsService } from '../../../services/rss-actions.service';
import { RssStoreService } from '../../../services/rss-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { parseMagnet } from '../../../utils/magnet';
import { htmlToText, parseEpisodeFilter, suggestWords } from '../../../utils/rss';

const PAGE = 100;

type Day = 'today' | 'yesterday' | 'earlier';

interface ArticleRow {
  article: RssArticle;
  time: string;
  watch: string | undefined;
  added: boolean;
}

const sameMembers = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((member) => b.has(member));

/** The articles of the feeds in one list, which the sidebar and the search narrow. */
@Component({
  selector: 'app-rss',
  imports: [BbBtnContent, BbCallout, BbSpinner, BbSwitch, FontAwesomeModule, TranslatePipe],
  templateUrl: './rss.html',
  styleUrl: './rss.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Rss {
  protected readonly store = inject(RssStoreService);
  protected readonly watchEpisodes = computed(() =>
    parseEpisodeFilter(this.store.currentWatch()?.episodeFilter ?? ''),
  );
  protected readonly actions = inject(RssActionsService);
  protected readonly isPhone = inject(PlatformService).isPhone;
  private readonly torrentStore = inject(TorrentStoreService);
  private readonly commandBus = inject(CommandBusService);
  private readonly electronService = inject(ElectronService);
  private readonly dateFormat = inject(DateFormatService);
  private readonly clock = inject(MinuteClockService);

  protected readonly icons = {
    faArrowUpRightFromSquare,
    faCheck,
    faDownload,
    faEye,
    faMagnifyingGlass,
    faPen,
    faPlus,
    faRotate,
    faRss,
    faTriangleExclamation,
    faXmark,
  };

  /** Which switch of the server keeps this from working. */
  protected readonly off = computed<'processing' | 'autoDownload' | null>(() => {
    const options = this.store.options();
    if (!options) return null;
    if (!options.processing) return 'processing';
    const waiting = this.store.watches().some((watch) => watch.enabled);
    return waiting && !options.autoDownload ? 'autoDownload' : null;
  });
  protected readonly searching = computed(() => this.store.query().trim() !== '');
  protected readonly downloadable = computed(
    () => this.store.visible().filter((article) => article.torrentUrl).length,
  );

  /** Another selection starts at the top again. */
  private readonly limit = linkedSignal({
    source: () => [this.store.scope(), this.store.query(), this.store.unreadOnly()],
    computation: () => PAGE,
  });
  protected readonly hiddenCount = computed(() =>
    Math.max(0, this.store.visible().length - this.limit()),
  );

  /** The articles that are among the torrents, known by the hash of a magnet or by their name. */
  private readonly added = computed<ReadonlySet<string>>(
    () => {
      const torrents = this.torrentStore.torrentsMap();
      const names = new Set([...torrents.values()].map((torrent) => torrent.name));
      return new Set(
        this.store
          .articles()
          .filter(({ title, torrentUrl }) => {
            if (!torrentUrl) return false;
            const hash = parseMagnet(torrentUrl).infoHash;
            return (hash !== null && torrents.has(hash)) || names.has(title);
          })
          .map((article) => article.key),
      );
    },
    { equal: sameMembers },
  );

  protected readonly groups = computed(() => {
    const groups: Record<Day, ArticleRow[]> = { today: [], yesterday: [], earlier: [] };
    const midnight = new Date(this.clock.now()).setHours(0, 0, 0, 0);
    const before = new Date(midnight);
    before.setDate(before.getDate() - 1);
    const { locale, datePattern } = this.dateFormat.resolved();

    for (const article of this.store.visible().slice(0, this.limit())) {
      const at = article.date?.getTime() ?? 0;
      const day: Day = at >= midnight ? 'today' : at >= before.getTime() ? 'yesterday' : 'earlier';
      groups[day].push({
        article,
        time: article.date
          ? formatDate(article.date, day === 'earlier' ? datePattern : 'shortTime', locale)
          : '',
        watch: this.store.watchOf().get(article.key),
        added: this.added().has(article.key),
      });
    }
    return (Object.entries(groups) as [Day, ArticleRow[]][])
      .map(([day, rows]) => ({ day, rows }))
      .filter(({ rows }) => rows.length > 0);
  });

  /** Of the open article only: turning HTML into text takes time. */
  protected readonly description = computed(() => {
    const key = this.store.openKey();
    const article = key === null ? null : this.store.articles().find((a) => a.key === key);
    return article ? htmlToText(article.description) : '';
  });

  protected search(event: Event): void {
    this.store.query.set((event.target as HTMLInputElement).value);
  }

  protected showMore(): void {
    this.limit.update((limit) => limit + PAGE);
  }

  protected watchSearch(): void {
    void this.actions.editWatch(null, this.store.query().trim(), this.store.currentFeed());
  }

  protected watchLike(article: RssArticle): void {
    void this.actions.editWatch(null, suggestWords(article.title));
  }

  protected download(article: RssArticle): void {
    if (!article.torrentUrl) return;
    this.commandBus.emit({ type: 'UI_ADD_TORRENT', mode: 'link', links: [article.torrentUrl] });
    void this.store.markRead([article]);
  }

  protected openLink(article: RssArticle): void {
    if (article.link) this.electronService.openExternalUrl(article.link);
  }
}
