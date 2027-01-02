import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  Signal,
  afterNextRender,
  computed,
  inject,
  input,
  runInInjectionContext,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DEFAULT_LOCALE, LANGUAGE_LOCALE_MAP } from '../../models/general-settings.model';
import { PlatformService } from '../../services/platform.service';
import { observeWidth } from '../../utils/observe-width';
import {
  Piece,
  PieceFile,
  countPieces,
  markSkipped,
  pieceGrid,
  squarePath,
} from '../../utils/pieces';
import { BbProgressVariant } from '../bb-progress/bb-progress.types';

const TEXT = 'components.piece-map.';
const NAMES = {
  [Piece.Have]: 'have',
  [Piece.Downloading]: 'downloading',
  [Piece.Missing]: 'missing',
  [Piece.Skipped]: 'skipped',
} as const;
type PieceName = (typeof NAMES)[Piece];

/** A line of this width is drawn inside the square. */
const OUTLINE: Record<Piece, number> = {
  [Piece.Have]: 0,
  [Piece.Downloading]: 0.75,
  [Piece.Missing]: 0,
  [Piece.Skipped]: 0.5,
};

/** The squares on the screen, as one path for each state. */
type Layer = Record<PieceName, string> & { id: string; dim: boolean };

const emptyLayer = (id: string, dim: boolean): Layer => ({
  id,
  dim,
  have: '',
  downloading: '',
  missing: '',
  skipped: '',
});

/** Every piece of a torrent as a square. Only the rows on the screen are drawn. */
@Component({
  selector: 'app-bb-piece-map',
  imports: [FormsModule, NgSelectModule, TranslatePipe],
  templateUrl: './bb-piece-map.html',
  styleUrl: './bb-piece-map.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.bb-piece-map--phone]': 'phone()',
    '[style.--bb-piece-color]': '"var(--bs-" + variant() + ")"',
    '(window:resize)': 'measureHeight()',
  },
})
export class BbPieceMap {
  readonly states = input.required<readonly number[]>();
  readonly files = input<readonly PieceFile[]>([]);
  readonly variant = input<BbProgressVariant>('primary');

  private readonly injector = inject(Injector);
  private readonly translate = inject(TranslateService);
  private readonly platform = inject(PlatformService);
  protected readonly touch = this.platform.isTouch;
  protected readonly phone = this.platform.isPhone;
  protected readonly text = TEXT;

  private readonly locale =
    LANGUAGE_LOCALE_MAP[this.translate.getCurrentLang() ?? ''] ?? DEFAULT_LOCALE;

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');
  private readonly observed = signal<Signal<number> | null>(null);
  private readonly width = computed(() => this.observed()?.() ?? 0);
  private readonly room = signal(0);
  protected readonly scrollTop = signal(0);

  /** The file whose pieces stand out. */
  protected readonly file = signal<PieceFile | null>(null);
  private readonly selected = signal<number | null>(null);

  private readonly pieces = computed(() => markSkipped(this.states(), this.files()));
  protected readonly grid = computed(() => {
    const width = this.width();
    if (!width) return { columns: 1, rows: 0, size: 0 };
    const limits = this.touch() ? { min: 15, max: 22 } : { min: 12, max: 20 };
    return pieceGrid(this.pieces().length, width, this.room(), limits);
  });

  protected readonly legend = computed(() =>
    [Piece.Have, Piece.Downloading, Piece.Missing, Piece.Skipped]
      .map((piece) => ({ id: NAMES[piece], count: countPieces(this.pieces(), piece) }))
      .filter(({ id, count }) => id !== 'skipped' || count > 0)
      .map(({ id, count }) => ({ id, count: this.format(count) })),
  );

  private readonly shownRows = computed(() => {
    const { rows, size } = this.grid();
    if (!size) return { from: 0, to: 0 };
    return {
      from: Math.min(rows, Math.floor(this.scrollTop() / size)),
      to: Math.min(rows, Math.ceil((this.scrollTop() + this.room()) / size) + 1),
    };
  });
  protected readonly top = computed(() => this.shownRows().from * this.grid().size);
  protected readonly height = computed(
    () => (this.shownRows().to - this.shownRows().from) * this.grid().size,
  );

  protected readonly layers = computed<Layer[]>(() => {
    const pieces = this.pieces();
    const { columns, size } = this.grid();
    const { from, to } = this.shownRows();
    const file = this.file();
    const shown = emptyLayer('shown', false);
    const dimmed = emptyLayer('dimmed', true);
    for (let i = from * columns; i < Math.min(pieces.length, to * columns); i++) {
      const layer = file && (i < file.first || i > file.last) ? dimmed : shown;
      const piece = pieces[i];
      layer[NAMES[piece]] += squarePath(
        i % columns,
        Math.floor(i / columns) - from,
        size,
        OUTLINE[piece],
      );
    }
    return [dimmed, shown];
  });

  protected readonly selectedPath = computed(() => {
    const index = this.selected();
    const { columns, size } = this.grid();
    if (index === null || !size) return '';
    return squarePath(index % columns, Math.floor(index / columns) - this.shownRows().from, size);
  });

  protected readonly info = computed(() => {
    const index = this.selected();
    const pieces = this.pieces();
    if (index !== null && index < pieces.length) {
      const [first, ...others] = this.files().filter((f) => index >= f.first && index <= f.last);
      const state = this.instant(NAMES[pieces[index]]).toLocaleLowerCase(this.locale);
      return {
        title: this.instant('piece', { number: this.format(index + 1) }),
        state,
        detail: first?.name ?? '',
        more:
          others.length > 0
            ? this.instant('more-files', { count: this.format(others.length) })
            : '',
      };
    }
    const file = this.file();
    if (!file) return null;
    return {
      title: file.name,
      state: '',
      more: '',
      detail: this.instant('file-pieces', {
        have: this.format(countPieces(pieces, Piece.Have, file)),
        count: this.format(file.last - file.first + 1),
      }),
    };
  });

  constructor() {
    afterNextRender(() => {
      this.measureHeight();
      this.observed.set(
        runInInjectionContext(this.injector, () => observeWidth(this.area().nativeElement)),
      );
    });
  }

  /** The style sheet decides how high the map can be; the squares are sized for that. */
  protected measureHeight(): void {
    const max = parseFloat(getComputedStyle(this.scroller().nativeElement).maxHeight);
    this.room.set(Number.isFinite(max) ? max : 480);
  }

  protected highlight(file: PieceFile | null): void {
    this.file.set(file);
    this.selected.set(null);
    if (file) this.scrollTo(file.first, true);
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.selected.set(this.pieceAt(event));
  }

  protected onPointerLeave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.selected.set(null);
  }

  /** A tap; scrolling ends with a cancel instead. */
  protected onPointerUp(event: PointerEvent): void {
    this.selected.set(this.pieceAt(event));
  }

  protected onKeydown(event: KeyboardEvent): void {
    const { columns } = this.grid();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (!step) return;
    event.preventDefault();
    const current = this.selected();
    const next = current === null ? (this.file()?.first ?? 0) : current + step;
    if (next < 0 || next >= this.pieces().length) return;
    this.selected.set(next);
    this.scrollTo(next);
  }

  private pieceAt(event: PointerEvent): number | null {
    const { columns, size } = this.grid();
    const box = this.area().nativeElement.getBoundingClientRect();
    const column = Math.floor((event.clientX - box.left) / size);
    const index = Math.floor((event.clientY - box.top) / size) * columns + column;
    return column >= 0 && column < columns && index >= 0 && index < this.pieces().length
      ? index
      : null;
  }

  /** Scrolls only as much as needed, or puts the row of the piece near the top. */
  private scrollTo(index: number, toTop = false): void {
    const { columns, size } = this.grid();
    const element = this.scroller().nativeElement;
    const top = Math.floor(index / columns) * size;
    if (toTop || top < element.scrollTop) element.scrollTop = Math.max(0, top - size);
    else if (top + size > element.scrollTop + this.room())
      element.scrollTop = top + size - this.room();
  }

  private format(value: number): string {
    return value.toLocaleString(this.locale);
  }

  private instant(key: string, params?: Record<string, string>): string {
    return this.translate.instant(TEXT + key, params);
  }
}
