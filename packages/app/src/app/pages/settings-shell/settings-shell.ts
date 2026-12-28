import { NgComponentOutlet } from '@angular/common';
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
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faChevronLeft } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe } from '@ngx-translate/core';
import { BbSpinner } from '../../components/bb-spinner/bb-spinner';
import { AppCommand } from '../../models/command.model';
import { BackService } from '../../services/back.service';
import { PlatformService } from '../../services/platform.service';
import { isNarrow, observeWidth } from '../../utils/observe-width';
import {
  SettingsEntry,
  SettingsNavGroup,
  SettingsPageConfig,
  SettingsPageStatus,
  SettingsPaneDef,
} from './settings-shell.model';

/** Below this width the menu and the pane take turns instead of sitting side by side. */
const NARROW_BELOW = 900;

/**
 * Master-detail layout of the settings: menu on the left, pane on the right; on a narrow window
 * the menu is the page and a pane covers it. Presentational only.
 *
 * Every pane stays mounted and only the selected one is shown.
 */
@Component({
  selector: 'app-settings-shell',
  imports: [NgComponentOutlet, RouterLink, FontAwesomeModule, TranslatePipe, BbSpinner],
  templateUrl: './settings-shell.html',
  styleUrl: './settings-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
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

  public readonly icons = { faChevronLeft };

  private readonly platform = inject(PlatformService);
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
