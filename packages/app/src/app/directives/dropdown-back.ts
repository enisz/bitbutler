import { DestroyRef, Directive, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbDropdown } from '@ng-bootstrap/ng-bootstrap';
import { BackService } from '../services/back.service';

/** Closes an open dropdown menu on the back button of a phone or tablet. */
@Directive({ selector: '[ngbDropdown]' })
export class DropdownBack {
  constructor() {
    const back = inject(BackService);
    const dropdown = inject(NgbDropdown);
    let remove: (() => void) | undefined;

    dropdown.openChange.pipe(takeUntilDestroyed()).subscribe((open) => {
      remove?.();
      remove = open ? back.push(() => dropdown.close()) : undefined;
    });
    inject(DestroyRef).onDestroy(() => remove?.());
  }
}
