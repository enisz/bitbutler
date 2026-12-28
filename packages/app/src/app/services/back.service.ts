import { Injectable, computed, effect } from '@angular/core';

/** What the back button of a phone closes: whatever opened last comes first. */
@Injectable({ providedIn: 'root' })
export class BackService {
  private readonly entries: { close: () => void }[] = [];

  start(): void {
    window.bitbutler.window.onBack(() => this.back());
  }

  /** Returns the removal. An entry stays until then: its `close` may have to ask the user first. */
  push(close: () => void): () => void {
    const entry = { close };
    this.entries.push(entry);
    return () => {
      const index = this.entries.indexOf(entry);
      if (index >= 0) this.entries.splice(index, 1);
    };
  }

  /** `push` for as long as `open` is true. Call it where an effect can be created. */
  closeWhile(open: () => boolean, close: () => void): void {
    const isOpen = computed(open);
    effect((onCleanup) => {
      if (isOpen()) onCleanup(this.push(close));
    });
  }

  /** False when nothing is open. */
  back(): boolean {
    const top = this.entries.at(-1);
    top?.close();
    return top !== undefined;
  }
}
