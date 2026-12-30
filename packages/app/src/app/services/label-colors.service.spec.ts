import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LabelColors } from '../models/label-color.model';
import { LabelColorsService } from './label-colors.service';
import { ServerStoreService } from './server-store.service';
import { SettingsService } from './settings.service';

describe('LabelColorsService', () => {
  let service: LabelColorsService;
  let rows: Record<string, LabelColors>;
  const set = vi.fn();
  const stored = () => rows['LabelColorsService.s1']?.colors ?? {};

  beforeEach(async () => {
    rows = {
      'LabelColorsService.s1': {
        colors: {
          tag_new: { color: 'ultraviolet', updatedAt: 1 },
          tag_4K: { color: 'amber', updatedAt: 1 },
        },
      },
    };
    set.mockReset().mockImplementation(async (id: string, value: LabelColors) => {
      rows[id] = structuredClone(value);
    });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SettingsService,
          useValue: { get: async (id: string) => structuredClone(rows[id] ?? null), set },
        },
        { provide: ServerStoreService, useValue: { currentServerId: signal('s1') } },
      ],
    });
    service = TestBed.inject(LabelColorsService);
    TestBed.tick();
    await service.set('tag', [], null);
  });

  it('knows a tag and a category of the same name apart', async () => {
    await service.set('category', ['4K'], 'blue');
    expect(service.of('tag', '4K')).toBe('amber');
    expect(service.of('category', '4K')).toBe('blue');
    expect(service.of('category', '4K/HDR')).toBeNull();
    expect(stored()['category_4K']).toEqual({ color: 'blue', updatedAt: expect.any(Number) });
  });

  it('shows no color for one that only a newer version knows, but keeps it', async () => {
    expect(service.of('tag', 'new')).toBeNull();
    await service.set('tag', ['a'], 'red');
    expect(stored()['tag_new']).toEqual({ color: 'ultraviolet', updatedAt: 1 });
  });

  it('sets and removes the color of several at once', async () => {
    await service.set('tag', ['4K', 'a', 'b'], 'red');
    expect(['4K', 'a', 'b'].map((name) => service.of('tag', name))).toEqual(['red', 'red', 'red']);
    await service.set('tag', ['4K', 'a', 'b', 'new'], null);
    expect(service.any()).toBe(false);
    expect(stored()).toEqual({});
  });

  it('does not write what does not change', async () => {
    await service.set('tag', ['4K'], 'amber');
    await service.set('tag', ['none'], null);
    expect(set).not.toHaveBeenCalledWith('LabelColorsService.s1', expect.anything());
  });
});
