import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Type,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faChevronLeft, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BbSpinner } from '../../components/bb-spinner/bb-spinner';
import { AppCommand } from '../../models/command.model';
import { BackService } from '../../services/back.service';
import { PlatformService } from '../../services/platform.service';
import { HighlightPart } from '../../utils/highlight';
import { isNarrow, observeWidth } from '../../utils/observe-width';
import {
  SettingMatch,
  findSettings,
  findWordsOnPage,
  highlightWords,
  matchesAllWords,
  readSettings,
  searchWords,
} from '../../utils/settings-search';
import {
  SettingsEntry,
  SettingsNavGroup,
  SettingsPageConfig,
  SettingsPageStatus,
  SettingsPaneDef,
} from './settings-shell.model';

/** Below this width the menu and the pane take turns instead of sitting side by side. */
const NARROW_BELOW = 900;

/** So many settings are listed below a pane; one more is shown too, instead of a button for it. */
const MAX_HITS = 5;
/** The name of the marks on the open pane, see styles.scss. */
const MARKS = 'bb-settings-search';
const FOUND_CLASS = 'bb-setting-found';

interface MenuHit extends SettingMatch {
  name: HighlightPart[];
}

interface MenuItem {
  entry: SettingsEntry;
  label: HighlightPart[];
  hits: MenuHit[];
  /** The hits behind the "more" button. */
  more: number;
}

interface MenuGroup {
  group: SettingsNavGroup;
  items: MenuItem[];
}

/**
 * Master-detail layout of the settings: menu on the left, pane on the right; on a narrow window
 * the menu is the page and a pane covers it. Presentational only.
 *
 * Every pane stays mounted and only the selected one is shown.
 */
@Component({
  selector: 'app-settings-shell',
  imports: [
    NgComponentOutlet,
    NgTemplateOutlet,
    RouterLink,
    FontAwesomeModule,
    TranslatePipe,
    BbSpinner,
  ],
  templateUrl: './settings-shell.html',
  styleUrl: './settings-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'onWindowKeyDown($event)' },
})
export class SettingsShell {
  public readonly config = input.required<SettingsPageConfig>();
  /** The pane the URL selects, or null for none (which a narrow window shows as the menu). */
  public readonly activePaneId = input<string | null>(null);
  public readonly preferencesStatus = input<SettingsPageStatus>('ready');
  public readonly errorKey = input('');
  public readonly signedIn = input(true);

  public readonly action = output<AppCommand>();
  public readonly back = output<void>();
  public readonly closePane = output<void>();
  public readonly retry = output<void>();

  public readonly icons = { faChevronLeft, faMagnifyingGlass, faXmark };

  private readonly platform = inject(PlatformService);
  private readonly modalService = inject(NgbModal);
  private readonly translateService = inject(TranslateService);
  private readonly languageChanged = toSignal(this.translateService.onLangChange);
  public readonly narrow = isNarrow(observeWidth(inject(ElementRef)), NARROW_BELOW);

  private isAvailable(entry: SettingsEntry): boolean {
    if (entry.requires && !this.platform.can(entry.requires)) return false;
    if (entry.kind === 'action' && entry.requiresServer && !this.signedIn()) return false;
    return !(entry.kind === 'pane' && entry.hideOnPhone && this.platform.isPhone());
  }

  public readonly groups = computed<SettingsNavGroup[]>(() =>
    this.config()
      .groups.filter((group) => this.signedIn() || !group.requiresServer)
      .map((group) => ({
        ...group,
        entries: group.entries.filter((entry) => this.isAvailable(entry)),
      }))
      .filter((group) => group.entries.length > 0),
  );

  public readonly panes = computed<SettingsPaneDef[]>(() =>
    this.groups()
      .flatMap((group) => group.entries)
      .filter((entry): entry is SettingsPaneDef => entry.kind === 'pane'),
  );

  /** The pane on screen. A wide window always shows one, starting with the first. */
  public readonly activePane = computed<SettingsPaneDef | null>(
    () =>
      this.panes().find((pane) => pane.id === this.activePaneId()) ??
      (this.narrow() ? null : (this.panes()[0] ?? null)),
  );

  public readonly loadedComponents = signal<ReadonlyMap<string, Type<unknown>>>(new Map());

  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  private readonly nav = viewChild<ElementRef<HTMLElement>>('nav');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  public readonly query = signal('');
  private readonly words = computed(() => searchWords(this.query()));
  public readonly searching = computed(() => this.words().length > 0);
  /** Raised when the text of the panes changed as a whole, so the search reads them again. */
  private readonly panesRead = signal(0);
  private readonly expandedPanes = linkedSignal<readonly string[], ReadonlySet<string>>({
    source: this.words,
    computation: () => new Set(),
  });
  /** A chosen hit, until its pane is on the screen. */
  private readonly target = signal<{ paneId: string; element: HTMLElement } | null>(null);
  private readonly searchRequested = signal(false);

  /** The menu: everything, or while searching what has a match. */
  public readonly menu = computed<MenuGroup[]>(() => {
    this.languageChanged();
    this.panesRead();
    const words = this.words();
    return this.groups()
      .map((group) => ({
        group,
        items: group.entries
          .map((entry) => this.menuItem(entry, words))
          .filter((item) => item !== null),
      }))
      .filter(({ items }) => items.length > 0);
  });

  // A browser drops the scroll position of a hidden element, so the menu's is kept here.
  private navScrollTop = 0;

  constructor() {
    const removeFromBack = inject(BackService).push(() =>
      this.narrow() && this.activePane() ? this.closePane.emit() : this.back.emit(),
    );
    inject(DestroyRef).onDestroy(removeFromBack);

    effect(() => {
      void this.loadPanes(this.panes());
    });

    effect(() => {
      this.activePane();
      const element = this.content()?.nativeElement;
      if (element) element.scrollTop = 0;
    });

    afterRenderEffect(() => {
      const nav = this.nav()?.nativeElement;
      if (nav && this.narrow() && !this.activePane()) nav.scrollTop = this.navScrollTop;
    });

    inject(BackService).closeWhile(
      () => this.searching() && !this.menuCovered(),
      () => this.query.set(''),
    );

    afterRenderEffect(() => {
      this.languageChanged();
      this.loadedComponents();
      this.preferencesStatus();
      this.panesRead.update((count) => count + 1);
    });

    let wasSearching = false;
    afterRenderEffect(() => {
      this.words();
      const nav = this.nav()?.nativeElement;
      if (!nav) return;
      if (this.searching()) nav.scrollTop = 0;
      else if (wasSearching) nav.querySelector('.active')?.scrollIntoView?.({ block: 'nearest' });
      wasSearching = this.searching();
    });

    afterRenderEffect(() => {
      if (!this.searchRequested() || this.menuCovered()) return;
      const field = this.searchInput()?.nativeElement;
      field?.focus();
      field?.select();
      this.searchRequested.set(false);
    });

    afterRenderEffect(() => {
      const target = this.target();
      if (!target || target.paneId !== this.activePane()?.id) return;
      this.target.set(null);
      this.reveal(target.element);
    });

    afterRenderEffect(() => {
      this.panesRead();
      this.markWords(this.searching() && !!this.activePane());
    });
    inject(DestroyRef).onDestroy(() => this.markWords(false));
  }

  /** On a narrow window an open pane is in front of the menu. */
  private menuCovered(): boolean {
    return this.narrow() && !!this.activePane();
  }

  private menuItem(entry: SettingsEntry, words: readonly string[]): MenuItem | null {
    const name: string = this.translateService.instant(entry.labelKey);
    const label = highlightWords(name, words);
    if (words.length === 0) return { entry, label, hits: [], more: 0 };
    if (entry.kind === 'action') {
      return matchesAllWords(name, words) ? { entry, label, hits: [], more: 0 } : null;
    }

    const element = this.paneElement(entry.id);
    // A pane that always fills the height is a list, and its rows are not settings.
    const found =
      element && entry.fillHeight !== 'always'
        ? findSettings(readSettings(element, name), words, name)
        : [];
    const description = entry.descriptionKey
      ? this.translateService.instant(entry.descriptionKey)
      : '';
    if (found.length === 0 && !matchesAllWords(`${name} ${description}`, words)) return null;

    const all = this.expandedPanes().has(entry.id) || found.length <= MAX_HITS + 1;
    const shown = all ? found : found.slice(0, MAX_HITS);
    return {
      entry,
      label,
      hits: shown.map((match) => ({ ...match, name: highlightWords(match.setting.name, words) })),
      more: found.length - shown.length,
    };
  }

  private paneElement(id: string): HTMLElement | null {
    return this.content()?.nativeElement.querySelector<HTMLElement>(`[data-pane="${id}"]`) ?? null;
  }

  private reveal(element: HTMLElement): void {
    if (!element.isConnected) return;
    element.scrollIntoView?.({ block: 'center' });
    element.classList.remove(FOUND_CLASS);
    void element.offsetWidth; // starts the animation again
    element.classList.add(FOUND_CLASS);
    const onEnd = (event: Event): void => {
      if (event.target !== element) return;
      element.classList.remove(FOUND_CLASS);
      element.removeEventListener('animationend', onEnd);
    };
    element.addEventListener('animationend', onEnd);
  }

  /** Marks the words on the open pane. An old WebView without this API shows no marks. */
  private markWords(mark: boolean): void {
    if (typeof Highlight === 'undefined') return;
    const pane = this.activePane();
    if (!mark || !pane || pane.fillHeight === 'always') {
      CSS.highlights.delete(MARKS);
      return;
    }
    const description = this.content()?.nativeElement.querySelector(
      '.bb-settings__pane-description',
    );
    const ranges = [description, this.paneElement(pane.id)].flatMap((element) =>
      element ? findWordsOnPage(element, this.words()) : [],
    );
    CSS.highlights.set(MARKS, new Highlight(...ranges));
  }

  protected openHit(paneId: string, hit: MenuHit): void {
    this.target.set({ paneId, element: hit.setting.element });
  }

  protected showAllHits(paneId: string): void {
    this.expandedPanes.update((ids) => new Set([...ids, paneId]));
    // The button is gone with its focus. On touch the field would open the keyboard.
    if (!this.platform.isTouch()) this.focusSearchField();
  }

  protected clearSearch(): void {
    this.query.set('');
    this.focusSearchField();
  }

  private focusSearchField(): void {
    this.searchInput()?.nativeElement.focus();
  }

  protected onWindowKeyDown(event: KeyboardEvent): void {
    if (!event.ctrlKey || event.key.toLowerCase() !== 'k') return;
    if (this.modalService.hasOpenModals()) return;
    event.preventDefault();
    if (this.menuCovered()) this.closePane.emit();
    this.searchRequested.set(true);
  }

  /** Enter in the field opens the first hit or pane, but never runs an action such as Quit. */
  protected openFirst(): void {
    if (!this.searching()) return;
    const nav = this.nav()?.nativeElement;
    (
      nav?.querySelector<HTMLElement>('.bb-settings__hit') ??
      nav?.querySelector<HTMLElement>('a.bb-settings__nav-item')
    )?.click();
  }

  /** The arrows go from the field through the menu and back; Escape clears the search. */
  protected onMenuKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.query()) {
      event.preventDefault();
      event.stopPropagation();
      this.clearSearch();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const field = this.searchInput()?.nativeElement;
    const nav = this.nav()?.nativeElement;
    if (!field || !nav) return;
    const stops = [field, ...nav.querySelectorAll<HTMLElement>('a, button')];
    const from = stops.indexOf(document.activeElement as HTMLElement);
    if (from < 0) return;
    event.preventDefault();
    stops[from + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  }

  protected onNavScroll(event: Event): void {
    this.navScrollTop = (event.target as HTMLElement).scrollTop;
  }

  private async loadPanes(panes: SettingsPaneDef[]): Promise<void> {
    const entries = await Promise.all(
      panes.map(async (pane) => [pane.id, await pane.loadComponent()] as const),
    );
    this.loadedComponents.set(new Map(entries));
  }
}
