import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import pkg from '../../../../package.json';
import { FAMILY_ACCENT_COLORS, ThemeFamily } from '../../services/theme.service';
import { DISC_FILL, RING_RADIUS, logoShape } from './logo-drawing';
import {
  NUMBER_FILL,
  NUMBER_OUTLINE,
  PLATE_CENTER,
  SHADOW_TOP,
  SMALLEST_WITH_NUMBER,
  majorOf,
  versionNumber,
} from './version-number';

let nextId = 0;

@Component({
  selector: 'app-bb-logo',
  standalone: true,
  imports: [],
  templateUrl: './bb-logo.html',
  styleUrl: './bb-logo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BbLogo {
  /**
   * The clip is found by id, so each logo needs its own: with a shared one every logo uses the
   * first in the page, and when that one is hidden the clip fails.
   */
  protected readonly clipId = `bb-logo-ring-${nextId++}`;
  readonly size = input<number>(190);
  /** Pins the logo to a specific theme family's accent color instead of the active theme's. */
  readonly family = input<ThemeFamily | undefined>(undefined);

  /** Stands on the plate, unless the logo is too small for it. */
  readonly major = input<number | null>(majorOf(pkg.version));

  protected readonly version = computed(() => {
    const major = this.major();
    return major === null || this.size() < SMALLEST_WITH_NUMBER ? null : versionNumber(major);
  });
  protected readonly shape = computed(() => logoShape(this.size()));
  protected readonly ringRadius = RING_RADIUS;
  protected readonly discFill = DISC_FILL;
  protected readonly shadowTop = SHADOW_TOP;
  protected readonly plateCenter = PLATE_CENTER;
  protected readonly numberFill = NUMBER_FILL;
  protected readonly numberOutline = NUMBER_OUTLINE;

  protected readonly accentColor = computed(() => {
    const family = this.family();
    return family ? FAMILY_ACCENT_COLORS[family] : null;
  });
}
