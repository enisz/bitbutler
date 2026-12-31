import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import {
  faChevronDown,
  faCircleInfo,
  faEye,
  faFloppyDisk,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { NgSelectComponent } from '@ng-select/ng-select';
import { TranslatePipe } from '@ngx-translate/core';
import { BbBtnContent } from '../../components/bb-btn-content/bb-btn-content';
import { CategorySelect } from '../../components/category-select/category-select';
import { BbSwitch } from '../../components/form-controls/bb-switch/bb-switch';
import { AutofocusDirective } from '../../directives/autofocus';
import type { ClosableModal } from '../../models/guardable-modal.interface';
import type { RssFeed, RssWatch } from '../../models/rss.model';
import { RssStoreService } from '../../services/rss-store.service';
import {
  cleanWords,
  episodeOf,
  parseEpisodeFilter,
  parseRegex,
  skipReason,
  toEpisodeFilter,
  watchMatcher,
} from '../../utils/rss';

/** More than this says nothing new about the words. */
const MAX_SHOWN = 50;
const MAX_PAUSE_DAYS = 365;

/** Tells the server what to download by itself, and shows what that fits right now. */
@Component({
  selector: 'app-rss-watch-editor',
  imports: [
    AutofocusDirective,
    BbBtnContent,
    BbSwitch,
    CategorySelect,
    FontAwesomeModule,
    NgSelectComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './rss-watch-editor.html',
  styleUrl: './rss-watch-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RssWatchEditor implements OnInit, ClosableModal {
  /** The watch to change; without one a new one is made. */
  public readonly watch = input<RssWatch | null>(null);
  /** For a new watch: the words, which are its name too. */
  public readonly words = input('');
  /** For a new watch: the only feed to look at. */
  public readonly feed = input<RssFeed | null>(null);

  protected readonly store = inject(RssStoreService);
  protected readonly activeModal = inject(NgbActiveModal);
  private readonly categorySelect = viewChild(CategorySelect);
  protected readonly icons = { faChevronDown, faCircleInfo, faEye, faFloppyDisk, faXmark };
  protected readonly maxShown = MAX_SHOWN;

  public readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    mustContain: new FormControl('', { nonNullable: true }),
    mustNotContain: new FormControl('', { nonNullable: true }),
    feeds: new FormControl<string[]>([], { nonNullable: true }),
    category: new FormControl<string | null>(null),
    start: new FormControl(true, { nonNullable: true }),
    season: new FormControl('', { nonNullable: true }),
    episodes: new FormControl('', { nonNullable: true }),
    onceOnly: new FormControl(false, { nonNullable: true }),
    pauseDays: new FormControl<number | null>(null),
    useRegex: new FormControl(false, { nonNullable: true }),
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  protected readonly saving = signal(false);

  // A watch is called by its words until it is given a name.
  private readonly name = computed(
    () => this.value().name?.trim() || this.value().mustContain?.trim() || '',
  );
  protected readonly nameTaken = computed(() =>
    this.store.watchNameTaken(this.name(), this.watch()?.name),
  );
  protected readonly noFeed = computed(() => !this.value().feeds?.length);
  protected readonly moreOpen = signal(false);

  /** The episode filter that the fields make; null when they make none. */
  protected readonly episodeFilter = computed(() => {
    const { season = '', episodes = '' } = this.value();
    const filter = toEpisodeFilter({ season, episodes });
    return filter === '' ? this.strangeFilter() : filter;
  });
  /** One that qBittorrent cannot read either. It stays until another one is entered. */
  protected readonly strangeFilter = computed(() => {
    const filter = this.watch()?.episodeFilter ?? '';
    return parseEpisodeFilter(filter) ? '' : filter;
  });
  protected readonly pauseInvalid = computed(() => {
    const days = this.value().pauseDays ?? 0;
    return !Number.isInteger(days) || days < 0 || days > MAX_PAUSE_DAYS;
  });
  /** The server may know patterns that are unknown here, so these can be saved. */
  protected readonly mustUnreadable = computed(
    () => !!this.value().useRegex && !parseRegex(this.value().mustContain ?? ''),
  );
  protected readonly notUnreadable = computed(
    () => !!this.value().useRegex && !parseRegex(this.value().mustNotContain ?? ''),
  );
  protected readonly canSave = computed(() => {
    // `dirty` is no signal: it is read again with every value.
    this.value();
    return (
      !this.saving() &&
      this.name() !== '' &&
      !this.nameTaken() &&
      !this.noFeed() &&
      this.episodeFilter() !== null &&
      !this.pauseInvalid() &&
      (this.watch() === null || this.form.dirty)
    );
  });

  protected readonly matches = computed(() => {
    const {
      mustContain = '',
      mustNotContain = '',
      feeds = [],
      useRegex = false,
      onceOnly = false,
      pauseDays,
    } = this.value();
    const episodeFilter = this.episodeFilter();
    if (episodeFilter === null) return [];
    // As they will be saved, so that a `|` just typed does not turn everything around.
    const clean = useRegex ? (words: string) => words : cleanWords;
    const history = {
      onceOnly,
      pauseDays: pauseDays ?? 0,
      episodes: this.watch()?.episodes ?? [],
      lastMatch: this.watch()?.lastMatch ?? null,
    };
    return this.store
      .articles()
      .filter(
        watchMatcher({
          mustContain: clean(mustContain),
          mustNotContain: clean(mustNotContain),
          feeds,
          useRegex,
          episodeFilter,
        }),
      )
      .map((article) => ({ article, skipped: skipReason(article, history) }));
  });
  protected readonly unreadMatches = computed(
    () => this.matches().filter(({ skipped }) => !skipped).length,
  );
  /** The server decides one after the other, so then not all of them are downloaded. */
  protected readonly notAll = computed(
    () => this.value().pauseDays || this.wantedEpisodes() < this.unreadMatches(),
  );
  private readonly wantedEpisodes = computed(() => {
    const wanted = this.matches().filter(({ skipped }) => !skipped);
    if (!this.value().onceOnly) return wanted.length;
    return new Set(wanted.map(({ article }) => episodeOf(article.title) ?? article.key)).size;
  });
  /** Empty words fit everything, which is worth saying. */
  protected readonly everything = computed(() => !this.value().mustContain?.trim());

  /** What saving leads to. */
  protected readonly outcome = computed(() => {
    const options = this.store.options();
    if (this.watch()?.enabled === false) return 'paused';
    if (options && (!options.processing || !options.autoDownload)) return 'off';
    if (this.unreadMatches() === 0) return 'later';
    return this.notAll() ? 'now-some' : 'now';
  });

  public ngOnInit(): void {
    const watch = this.watch();
    const known = this.store.feeds().map((feed) => feed.url);
    const feed = this.feed();
    this.form.setValue({
      name: watch?.name ?? '',
      mustContain: watch?.mustContain ?? this.words(),
      mustNotContain: watch?.mustNotContain ?? '',
      feeds: watch ? known.filter((url) => watch.feeds.includes(url)) : feed ? [feed.url] : known,
      category: watch?.category || null,
      start: !watch?.stopped,
      ...(parseEpisodeFilter(watch?.episodeFilter ?? '') ?? { season: '', episodes: '' }),
      onceOnly: watch?.onceOnly ?? false,
      pauseDays: watch?.pauseDays || null,
      useRegex: watch?.useRegex ?? false,
    });
    this.moreOpen.set(
      !!watch && (!!watch.episodeFilter || watch.onceOnly || !!watch.pauseDays || watch.useRegex),
    );
  }

  /** What the field for the words says below itself. */
  protected hint(field: 'must' | 'not', unreadable: boolean): string {
    if (unreadable) return 'regex-unreadable';
    if (field === 'must' && this.everything()) return 'everything-hint';
    return this.value().useRegex ? 'regex-hint' : `${field}-hint`;
  }

  public hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  public isBusy(): boolean {
    return this.saving();
  }

  public async save(): Promise<void> {
    if (!this.canSave()) return;
    this.saving.set(true);
    try {
      if (!(await this.categorySelect()?.ensureCategoryExists())) return;
      const { mustContain, mustNotContain, feeds, category, start, onceOnly, pauseDays, useRegex } =
        this.form.getRawValue();
      const known = new Set(this.store.feeds().map((feed) => feed.url));
      const saved = await this.store.saveWatch(this.watch()?.name ?? null, {
        name: this.name(),
        mustContain,
        mustNotContain,
        // A feed that is not there now may come back.
        feeds: [...feeds, ...(this.watch()?.feeds ?? []).filter((url) => !known.has(url))],
        category: category?.trim() ?? '',
        stopped: !start,
        useRegex,
        episodeFilter: this.episodeFilter() ?? '',
        onceOnly,
        pauseDays: pauseDays ?? 0,
      });
      if (saved) this.activeModal.close();
    } finally {
      this.saving.set(false);
    }
  }
}
