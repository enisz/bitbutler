import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faFileArrowDown, faPlug } from '@fortawesome/free-solid-svg-icons';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { OpenFilesService } from '../../services/open-files.service';
import { ToastService } from '../../services/toast.service';
import { activeViewId } from '../../utils/active-view-id';

const LINK_TYPES = ['text/uri-list', 'text/plain'];
const TEXT_FIELD = 'textarea, input, [contenteditable="true"]';

/** Takes torrent files and links that are dropped anywhere on the window, and shows that it can. */
@Component({
  selector: 'app-bb-drop-overlay',
  imports: [FontAwesomeModule, TranslatePipe],
  templateUrl: './bb-drop-overlay.html',
  styleUrl: './bb-drop-overlay.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbDropOverlay {
  private readonly openFiles = inject(OpenFilesService);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);

  protected readonly icons = { faFileArrowDown, faPlug };
  protected readonly state = signal<'hidden' | 'ready' | 'signed-out'>('hidden');

  /** What is dragged from the window itself, such as a selected text, is not for us. */
  private fromInside = false;

  constructor() {
    // Not host listeners: `dragover` comes several times a second, and each would check the view.
    const listening = new AbortController();
    const on = (type: 'dragstart' | 'dragend' | 'dragover' | 'dragleave' | 'drop') =>
      document.addEventListener(type, (event) => this[type](event), { signal: listening.signal });
    on('dragstart');
    on('dragend');
    on('dragover');
    on('dragleave');
    on('drop');
    inject(DestroyRef).onDestroy(() => listening.abort());
  }

  private dragstart(_event: DragEvent): void {
    this.fromInside = true;
  }

  private dragend(_event: DragEvent): void {
    this.fromInside = false;
  }

  private dragover(event: DragEvent): void {
    if (this.leaveAlone(event)) {
      this.state.set('hidden');
      return;
    }
    // Without this the window would open the dropped file in place of the app.
    event.preventDefault();
    const signedIn = this.isSignedIn();
    if (event.dataTransfer) event.dataTransfer.dropEffect = signedIn ? 'copy' : 'none';
    this.state.set(signedIn ? 'ready' : 'signed-out');
  }

  private dragleave(event: DragEvent): void {
    // Without a target it has left the window, not only an element in it.
    if (event.relatedTarget === null) this.state.set('hidden');
  }

  private drop(event: DragEvent): void {
    this.state.set('hidden');
    if (this.leaveAlone(event)) return;
    event.preventDefault();
    if (!event.dataTransfer || !this.isSignedIn()) return;

    const files = [...event.dataTransfer.files].filter(({ name }) => /\.torrent$/i.test(name));
    // A picture dragged from a browser comes with its address too, but it is no link to add.
    const links = event.dataTransfer.files.length > 0 ? [] : linksOf(event.dataTransfer);
    if (files.length > 0) {
      void this.openFiles.openDropped(files);
    } else if (links.length > 0) {
      this.openFiles.addLinks(links);
    } else {
      this.toastService.warning(
        this.translateService.instant('components.drop-overlay.nothing'),
        this.translateService.instant('components.drop-overlay.nothing-title'),
      );
    }
  }

  private isSignedIn(): boolean {
    return activeViewId(this.router.url) !== null;
  }

  /** A text can be dropped into a field as anywhere else. */
  private leaveAlone(event: DragEvent): boolean {
    const types = event.dataTransfer?.types ?? [];
    if (this.fromInside) return true;
    if (types.includes('Files')) return false;
    return (
      !LINK_TYPES.some((type) => types.includes(type)) ||
      (event.target instanceof Element && event.target.closest(TEXT_FIELD) !== null)
    );
  }
}

function linksOf(data: DataTransfer): string[] {
  const text = LINK_TYPES.map((type) => data.getData(type)).find((value) => value.trim()) ?? '';
  return [...new Set(text.split(/\s+/))].filter((word) => /^(magnet:\?|https?:\/\/)/i.test(word));
}
