import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { PlatformService } from '../../services/platform.service';
import { FakeResizeObserver } from '../../test-utils/fake-resize-observer';
import { mockTranslateService } from '../../test-utils/translate.mock';
import { PieceFile } from '../../utils/pieces';
import { BbPieceMap } from './bb-piece-map';

const FILES: PieceFile[] = [
  { name: 'E01.mkv', first: 0, last: 49, wanted: true },
  { name: 'E02.mkv', first: 49, last: 98, wanted: true },
  { name: 'extra.mkv', first: 99, last: 99, wanted: false },
];

describe('BbPieceMap', () => {
  let fixture: ComponentFixture<BbPieceMap>;
  let map: BbPieceMap;
  let restore: () => void;

  const query = (selector: string): HTMLElement | null =>
    fixture.nativeElement.querySelector(selector);
  const squares = (kind: string): number =>
    [...fixture.nativeElement.querySelectorAll('.bb-piece-map__' + kind)].reduce(
      (sum: number, path: Element) => sum + (path.getAttribute('d')?.match(/M/g)?.length ?? 0),
      0,
    );
  const pointer = (type: string, x: number, y: number, pointerType = 'mouse'): void => {
    const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    query('.bb-piece-map__area')!.dispatchEvent(event);
    fixture.detectChanges();
  };

  const create = async (states: number[], files: PieceFile[] = []): Promise<void> => {
    fixture = TestBed.createComponent(BbPieceMap);
    map = fixture.componentInstance;
    fixture.componentRef.setInput('states', states);
    fixture.componentRef.setInput('files', files);
    fixture.detectChanges();
    await fixture.whenStable();
    FakeResizeObserver.resizeAll(200);
    fixture.detectChanges();
  };

  beforeEach(() => {
    restore = FakeResizeObserver.install();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: {
            ...mockTranslateService(),
            instant: (key: string, params?: object) =>
              key.replace('components.piece-map.', '') + (params ? JSON.stringify(params) : ''),
          },
        },
        {
          provide: PlatformService,
          useValue: { isTouch: signal(false), isPhone: signal(false) },
        },
      ],
    });
  });

  afterEach(() => restore());

  it('draws a square for every piece by its state', async () => {
    await create([...Array(98).fill(2), 1, 0], FILES);
    expect([squares('have'), squares('downloading'), squares('missing')]).toEqual([98, 1, 0]);
    // The last one is only in a file that is not downloaded.
    expect(squares('skipped')).toBe(1);
    expect(query('[data-testid="legend-skipped"] b')?.textContent).toBe('1');
  });

  it('shows the not wanted state only when there is such a piece', async () => {
    await create([2, 0]);
    expect(query('[data-testid="legend-missing"]')).not.toBeNull();
    expect(query('[data-testid="legend-skipped"]')).toBeNull();
    expect(query('ng-select')).toBeNull();
  });

  it('draws only what is on the screen of a large torrent', async () => {
    await create(Array(24729).fill(2));
    const drawn = squares('have');
    expect(drawn).toBeGreaterThan(500);
    expect(drawn).toBeLessThan(1500);
  });

  it('tells about the piece under the mouse', async () => {
    await create(Array(100).fill(2), FILES);
    // Ten squares of 20 pixels in a row: piece 50 is the last of the first and the first of the second.
    pointer('pointermove', 185, 85);
    const lines = [...query('[data-testid="piece-info"]')!.children].map((line) =>
      line.textContent!.trim().replace(/\s+/g, ' '),
    );
    expect(lines).toEqual(['piece{"number":"50"} - have', 'E01.mkv more-files{"count":"1"}']);

    pointer('pointerleave', 0, 0);
    expect(map['info']()).toBeNull();
  });

  it('selects by a tap, not by the finger moving', async () => {
    await create(Array(100).fill(2), FILES);
    pointer('pointermove', 5, 5, 'touch');
    expect(map['info']()).toBeNull();
    pointer('pointerup', 5, 5, 'touch');
    pointer('pointerleave', 5, 5, 'touch');
    expect(map['info']()?.title).toBe('piece{"number":"1"}');
  });

  it('dims the pieces of the other files', async () => {
    await create(Array(100).fill(2), FILES);
    map['highlight'](FILES[1]);
    fixture.detectChanges();
    const dimmed = query('.bb-piece-map__dim .bb-piece-map__have')!.getAttribute('d')!;
    expect(dimmed.match(/M/g)).toHaveLength(50);
    expect(map['info']()).toEqual({
      title: 'E02.mkv',
      state: '',
      more: '',
      detail: 'file-pieces{"have":"50","count":"50"}',
    });
  });

  it('moves with the arrow keys and stays inside', async () => {
    await create(Array(100).fill(2), FILES);
    const press = (key: string) =>
      query('.bb-piece-map__scroller')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
    press('ArrowDown');
    expect(map['info']()?.title).toBe('piece{"number":"1"}');
    press('ArrowUp');
    expect(map['info']()?.title).toBe('piece{"number":"1"}');
    press('ArrowDown');
    press('ArrowRight');
    expect(map['info']()?.title).toBe('piece{"number":"12"}');
  });
});
