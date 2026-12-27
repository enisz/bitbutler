import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgSelectComponent } from '@ng-select/ng-select';
import type { QbCategory } from '../../models/torrent.model';
import { PlatformService } from '../../services/platform.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { CategorySelect } from './category-select';

describe('CategorySelect', () => {
  let component: CategorySelect;
  let fixture: ComponentFixture<CategorySelect>;
  let mockQbService: any;
  let categoriesMap: ReturnType<typeof signal<Map<string, QbCategory>>>;

  beforeEach(async () => {
    categoriesMap = signal(
      new Map<string, QbCategory>([
        ['movies', {} as QbCategory],
        ['tv', {} as QbCategory],
      ]),
    );
    mockQbService = {
      torrents: {
        categories: vi.fn().mockResolvedValue({ movies: {}, tv: {} }),
        createCategory: vi.fn().mockResolvedValue(undefined),
      },
    };

    await TestBed.configureTestingModule({
      imports: [CategorySelect],
      providers: [
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        { provide: QbService, useValue: mockQbService },
        { provide: TorrentStoreService, useValue: { categoriesMap } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CategorySelect);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('writeValue', () => {
    it('should set the select control value', () => {
      component.writeValue('movies');
      expect(component.selectControl.value).toBe('movies');
    });

    it('should set empty string for null', () => {
      component.writeValue(null);
      expect(component.selectControl.value).toBeNull();
    });
  });

  describe('setDisabledState', () => {
    it('should disable the control', () => {
      component.setDisabledState!(true);
      expect(component.selectControl.disabled).toBe(true);
    });

    it('should enable the control', () => {
      component.setDisabledState!(true);
      component.setDisabledState!(false);
      expect(component.selectControl.enabled).toBe(true);
    });
  });

  describe('addTag', () => {
    it('should return the trimmed term', () => {
      expect(component.addTag('  New Category  ')).toBe('New Category');
    });
  });

  describe('ensureCategoryExists', () => {
    beforeEach(async () => {
      await vi.waitUntil(() => component.categories().length > 0);
    });

    it('should return true and not call addCategory for an empty value', async () => {
      component.selectControl.setValue('');
      expect(await component.ensureCategoryExists()).toBe(true);
      expect(mockQbService.torrents.createCategory).not.toHaveBeenCalled();
    });

    it('should return true and not call createCategory for an existing category', async () => {
      component.selectControl.setValue('movies');
      expect(await component.ensureCategoryExists()).toBe(true);
      expect(mockQbService.torrents.createCategory).not.toHaveBeenCalled();
    });

    it('should create a new category and add it to the known list', async () => {
      component.selectControl.setValue('new-category');
      expect(await component.ensureCategoryExists()).toBe(true);
      expect(mockQbService.torrents.createCategory).toHaveBeenCalledWith(
        'server-1',
        'new-category',
        '',
      );
      expect(component.categories()).toContain('new-category');
    });

    it('should return false when createCategory fails', async () => {
      mockQbService.torrents.createCategory.mockRejectedValueOnce(new Error('failed'));
      component.selectControl.setValue('bad-category');
      expect(await component.ensureCategoryExists()).toBe(false);
      expect(component.categories()).not.toContain('bad-category');
    });
  });

  describe('initialization', () => {
    // The polling keeps the categories up to date; the select reads them instead of asking.
    it('lists the categories the polling already has, without a request', () => {
      expect(component.categories()).toEqual(['movies', 'tv']);
      expect(mockQbService.torrents.categories).not.toHaveBeenCalled();
    });

    it('follows the polling when a category is added or removed elsewhere', () => {
      categoriesMap.set(new Map([['music', {} as QbCategory]]));
      expect(component.categories()).toEqual(['music']);
    });

    it('should call onChange when selectControl value changes', () => {
      const onChange = vi.fn();
      component.registerOnChange(onChange);
      component.selectControl.setValue('movies');
      expect(onChange).toHaveBeenCalledWith('movies');
    });
  });

  it.each([
    ['touch', true, 0],
    ['mouse', false, 1],
  ])('autofocus on %s', async (_label, touch, calls) => {
    Object.defineProperty(TestBed.inject(PlatformService), 'isTouch', { value: () => touch });
    const focus = vi.spyOn(NgSelectComponent.prototype, 'focus').mockImplementation(() => {});

    const other = TestBed.createComponent(CategorySelect);
    other.componentRef.setInput('autofocus', true);
    other.detectChanges();
    await other.whenStable();

    expect(focus).toHaveBeenCalledTimes(calls);
    focus.mockRestore();
  });

  // ng-select takes '' as a chosen value and shows its clear button over an empty field.
  it.each([
    ['empty', '', false],
    ['no', null, false],
    ['a', 'movies', true],
  ])('shows the clear button only with a value (%s category)', (_label, value, shown) => {
    component.writeValue(value);
    fixture.detectChanges();
    expect(!!fixture.nativeElement.querySelector('.ng-clear-wrapper')).toBe(shown);
  });
});
