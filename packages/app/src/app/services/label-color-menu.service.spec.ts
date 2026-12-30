import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { LabelColor } from '../models/label-color.model';
import { LabelColorMenuService } from './label-color-menu.service';
import { LabelColorsService } from './label-colors.service';
import { ToastService } from './toast.service';

describe('LabelColorMenuService', () => {
  const known: Record<string, LabelColor> = { a: 'red', b: 'red', c: 'blue' };
  const set = vi.fn();
  const danger = vi.fn();
  let service: LabelColorMenuService;

  beforeEach(() => {
    set.mockReset().mockResolvedValue(undefined);
    danger.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LabelColorsService,
          useValue: { of: (_kind: string, name: string) => known[name] ?? null, set },
        },
        { provide: ToastService, useValue: { danger } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
    service = TestBed.inject(LabelColorMenuService);
  });

  it.each([
    ['one without a color', ['x'], null, false],
    ['one with a color', ['a'], 'red', true],
    ['several of the same color', ['a', 'b'], 'red', true],
    ['several of different colors', ['a', 'c'], null, true],
    ['some without a color', ['x', 'a'], null, true],
  ])('for %s', (_case, names, selected, removable) => {
    const [colors, remove] = service.entries('tag', names);
    expect(colors).toMatchObject({ kind: 'colors', selected });
    expect(!!remove).toBe(removable);
  });

  it('sets the picked color and says when it could not be saved', async () => {
    set.mockRejectedValue(new Error('full'));
    const [colors] = service.entries('category', ['x', 'y']);
    if (colors.kind === 'colors') colors.pick('lime');
    expect(set).toHaveBeenCalledWith('category', ['x', 'y'], 'lime');
    await vi.waitFor(() =>
      expect(danger).toHaveBeenCalledWith('full', 'components.label-color.save-failed-title'),
    );
  });
});
