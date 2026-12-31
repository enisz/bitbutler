import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { faFileArrowDown } from '@fortawesome/free-solid-svg-icons';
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

  protected readonly icons = { faFileArrowDown };
  protected readonly visible = signal(false);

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
      this.visible.set(false);
      return;
    }
    // Without this the window would open the dropped file in place of the app.
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.visible.set(true);
  }

  private dragleave(event: DragEvent): void {
    // Without a target it has left the window, not only an element in it.
    if (event.relatedTarget === null) this.visible.set(false);
  }

  private drop(event: DragEvent): void {
    this.visible.set(false);
    if (this.leaveAlone(event)) return;
    event.preventDefault();
    if (!event.dataTransfer) return;

    const files = [...event.dataTransfer.files].filter(({ name }) => /\.torrent$/i.test(name));
    // A picture dragged from a browser comes with its address too, but it is no link to add.
    const links = event.dataTransfer.files.length > 0 ? [] : linksOf(event.dataTransfer);
    if (files.length === 0 && links.length === 0) {
      this.warn('nothing');
    } else if (!this.isSignedIn()) {
      this.warn('signed-out');
    } else if (files.length > 0) {
      void this.openFiles.openDropped(files);
    } else {
      this.openFiles.addLinks(links);
    }
  }

  private warn(reason: 'nothing' | 'signed-out'): void {
    this.toastService.warning(
      this.translateService.instant(`components.drop-overlay.${reason}`),
      this.translateService.instant(`components.drop-overlay.${reason}-title`),
    );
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
