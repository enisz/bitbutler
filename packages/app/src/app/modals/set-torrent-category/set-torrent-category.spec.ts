import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { Torrent } from '../../models/torrent.model';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { footerOrder } from '../../test-utils/footer-order';
import { SetTorrentCategory } from './set-torrent-category';

describe('SetTorrentCategory', () => {
  let component: SetTorrentCategory;
  let fixture: ComponentFixture<SetTorrentCategory>;
  let mockActiveModal: Partial<NgbActiveModal>;

  beforeEach(async () => {
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [SetTorrentCategory],
      providers: [
        { provide: NgbActiveModal, useValue: mockActiveModal },
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        {
          provide: QbService,
          useValue: {
            torrents: {
              categories: vi.fn().mockResolvedValue({}),
              createCategory: vi.fn().mockResolvedValue(undefined),
              setCategory: vi.fn().mockResolvedValue(undefined),
            },
          },
        },
        { provide: ToastService, useValue: { danger: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SetTorrentCategory);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('torrent', { category: 'movies' } as Torrent);
    fixture.componentRef.setInput('hashes', ['hash-1']);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should pre-fill the category field with the torrent category', () => {
    expect(component.setTorrentCategoryForm.get('category')?.value).toBe('movies');
  });

  describe('canSave', () => {
    it('should return false when the form is not dirty', () => {
      expect(component.canSave()).toBe(false);
    });

    it('should return true when the form is dirty and valid', () => {
      component.setTorrentCategoryForm.get('category')?.setValue('tv');
      component.setTorrentCategoryForm.markAsDirty();
      expect(component.canSave()).toBe(true);
    });

    it('should return false while saving', () => {
      component.setTorrentCategoryForm.get('category')?.setValue('tv');
      component.setTorrentCategoryForm.markAsDirty();
      component.saving = true;
      expect(component.canSave()).toBe(false);
    });
  });

  describe('handleSubmit', () => {
    it('should apply the category to the hashes provided via the input, not the selection store', async () => {
      const mockQbService = TestBed.inject(QbService) as unknown as {
        torrents: { setCategory: ReturnType<typeof vi.fn> };
      };
      component.setTorrentCategoryForm.get('category')?.setValue('tv');
      await component.handleSubmit();
      expect(mockQbService.torrents.setCategory).toHaveBeenCalledWith('server-1', ['hash-1'], 'tv');
    });

    it('should create the category if it does not exist yet before saving', async () => {
      const mockQbService = TestBed.inject(QbService) as unknown as {
        torrents: {
          createCategory: ReturnType<typeof vi.fn>;
          setCategory: ReturnType<typeof vi.fn>;
        };
      };
      component.setTorrentCategoryForm.get('category')?.setValue('new-category');
      await component.handleSubmit();
      expect(mockQbService.torrents.createCategory).toHaveBeenCalledWith(
        'server-1',
        'new-category',
        '',
      );
      expect(mockQbService.torrents.setCategory).toHaveBeenCalledWith(
        'server-1',
        ['hash-1'],
        'new-category',
      );
    });

    it('should abort the submit if the category cannot be created', async () => {
      const mockQbService = TestBed.inject(QbService) as unknown as {
        torrents: {
          createCategory: ReturnType<typeof vi.fn>;
          setCategory: ReturnType<typeof vi.fn>;
        };
      };
      mockQbService.torrents.createCategory.mockRejectedValueOnce(new Error('failed'));
      component.setTorrentCategoryForm.get('category')?.setValue('bad-category');
      await component.handleSubmit();
      expect(mockQbService.torrents.setCategory).not.toHaveBeenCalled();
      expect(component.saving).toBe(false);
    });

    it('should show a danger toast with the raw error when setCategory fails', async () => {
      const mockQbService = TestBed.inject(QbService) as unknown as {
        torrents: { setCategory: ReturnType<typeof vi.fn> };
      };
      const mockToastService = TestBed.inject(ToastService) as unknown as {
        danger: ReturnType<typeof vi.fn>;
      };
      mockQbService.torrents.setCategory.mockRejectedValueOnce(new Error('disk full'));
      component.setTorrentCategoryForm.get('category')?.setValue('tv');

      await component.handleSubmit();

      expect(mockToastService.danger).toHaveBeenCalledWith(
        'disk full',
        'components.modals.set-torrent-category.toast.set-failed-title',
      );
    });
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
