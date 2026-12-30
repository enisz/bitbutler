import { Injectable, computed } from '@angular/core';
import type { QbClientData } from '@bitbutler/shared';
import {
  LABEL_COLORS,
  LabelColor,
  LabelColors,
  LabelKind,
  StoredLabelColor,
} from '../models/label-color.model';
import { ServerDataService } from './server-data.service';

type ColorMap = ReadonlyMap<string, StoredLabelColor>;

const NO_COLORS: ColorMap = new Map();
const KEY = 'color_';

const id = (kind: LabelKind, name: string) => `${kind}_${name}`;

/** The colors the user gave to the tags and categories of the current server, by their names. */
@Injectable({ providedIn: 'root' })
export class LabelColorsService extends ServerDataService<ColorMap> {
  protected readonly SERVICE = 'LabelColorsService';

  private readonly colors = computed(() => this.data() ?? NO_COLORS);

  public readonly count = computed(() => this.colors().size);

  /** Whether there is any. Without colors the lists have no marks in front of the names. */
  public readonly any = computed(() => this.count() > 0);

  public of(kind: LabelKind, name: string): LabelColor | null {
    const color = this.colors().get(id(kind, name))?.color;
    return LABEL_COLORS.find((known) => known === color) ?? null;
  }

  /** Null removes the color. */
  public set(kind: LabelKind, names: readonly string[], color: LabelColor | null): Promise<void> {
    return this.change((current) => {
      const colors = new Map(current);
      let changed = false;
      for (const name of names) {
        const key = id(kind, name);
        if ((colors.get(key)?.color ?? null) === color) continue;
        if (color) colors.set(key, { color, updatedAt: Date.now() });
        else colors.delete(key);
        changed = true;
      }
      return changed ? colors : null;
    });
  }

  protected parse(stored: unknown): ColorMap {
    const colors = (stored as Partial<LabelColors> | null)?.colors ?? {};
    return new Map(Object.entries(colors).filter(([, value]) => typeof value?.color === 'string'));
  }

  protected serialize(colors: ColorMap): LabelColors {
    return { colors: Object.fromEntries(colors) };
  }

  protected merge(local: ColorMap, remote: ColorMap): ColorMap {
    const colors = new Map(remote);
    for (const [key, color] of local) {
      const other = remote.get(key);
      if (!other || color.updatedAt > other.updatedAt) colors.set(key, color);
    }
    return colors;
  }

  public toEntries(colors: ColorMap): QbClientData {
    return Object.fromEntries([...colors].map(([key, color]) => [KEY + key, color]));
  }

  protected fromEntries(entries: QbClientData): ColorMap {
    const colors = Object.entries(entries).filter(([key]) => key.startsWith(KEY));
    return this.parse({
      colors: Object.fromEntries(colors.map(([key, color]) => [key.slice(KEY.length), color])),
    });
  }
}
