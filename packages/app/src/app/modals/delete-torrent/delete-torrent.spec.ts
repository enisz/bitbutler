import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { SelectionStoreService } from '../../services/selection-store.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { footerOrder } from '../../test-utils/footer-order';
import { DeleteTorrent } from './delete-torrent';

describe('DeleteTorrent', () => {
  let component: DeleteTorrent;
  let fixture: ComponentFixture<DeleteTorrent>;
  let mockActiveModal: Partial<NgbActiveModal>;
  let mockSelectionStore: Partial<SelectionStoreService>;
  let mockTorrentStore: { torrentsMap: ReturnType<typeof signal<Map<string, any>>> };

  beforeEach(async () => {
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };
    mockSelectionStore = {
      selected: signal([]) as any,
      selectedHashes: vi.fn().mockReturnValue([]) as any,
    };
    mockTorrentStore = { torrentsMap: signal(new Map()) };

    await TestBed.configureTestingModule({
      imports: [DeleteTorrent],
      providers: [
        { provide: NgbActiveModal, useValue: mockActiveModal },
        { provide: SelectionStoreService, useValue: mockSelectionStore },
        { provide: TorrentStoreService, useValue: mockTorrentStore },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteTorrent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialise removeFiles control to false by default', () => {
    expect(component.deleteForm.get('removeFiles')?.value).toBe(false);
  });

  it('should initialise removeFiles to true when defaultRemoveFiles is true', async () => {
    fixture.componentRef.setInput('defaultRemoveFiles', true);
    component.ngOnInit();
    expect(component.deleteForm.get('removeFiles')?.value).toBe(true);
  });

  describe('closeModal', () => {
    it('should close the modal with the removeFiles flag', () => {
      component.deleteForm.get('removeFiles')?.setValue(true);
      component.closeModal();
      expect(mockActiveModal.close).toHaveBeenCalledWith({ removeFiles: true });
    });
  });

  describe('dismissModal', () => {
    it('should dismiss the modal', () => {
      component.dismissModal();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });
  });

  describe('selected', () => {
    it('falls back to the selection store when no hashes override is set', () => {
      const torrent = { hash: 'abc', size: 100 } as any;
      (mockSelectionStore.selected as any).set([torrent]);

      expect(component.selected()).toEqual([torrent]);
    });

    it('resolves torrents from the store when a hashes override is set', () => {
      const torrent = { hash: 'xyz', size: 500 } as any;
      mockTorrentStore.torrentsMap.set(new Map([['xyz', torrent]]));
      fixture.componentRef.setInput('hashes', ['xyz']);

      expect(component.selected()).toEqual([torrent]);
    });

    it('ignores hashes that are missing from the torrent store', () => {
      mockTorrentStore.torrentsMap.set(new Map());
      fixture.componentRef.setInput('hashes', ['missing']);

      expect(component.selected()).toEqual([]);
    });
  });

  describe('wording and focus', () => {
    const KEY = 'components.modals.delete-torrent.';
    const pin = (...names: string[]) => {
      const map = new Map(names.map((name, i) => [`h${i}`, { hash: `h${i}`, name, size: 1 }]));
      mockTorrentStore.torrentsMap.set(map);
      fixture.componentRef.setInput('hashes', [...map.keys()]);
      fixture.detectChanges();
    };
    const text = (selector: string) =>
      (fixture.nativeElement.querySelector(selector) as HTMLElement).textContent!.trim();

    it('names a single torrent under the title and asks about it', () => {
      pin('ubuntu.iso');
      expect(text('.bb-modal-header__text .small')).toBe('ubuntu.iso');
      expect(text('.modal-body p')).toBe(KEY + 'message-one');
    });

    it('counts several torrents under the title and asks about them', () => {
      pin('a', 'b', 'c');
      expect(text('.bb-modal-header__text .small')).toContain('general.label.torrent-selected');
      expect(text('.modal-body p')).toBe(KEY + 'message-many');
    });

    it('focuses Cancel, not Delete, so a stray Enter deletes nothing', () => {
      const focused = fixture.nativeElement.querySelector('.modal-footer [autofocus]');
      expect(focused.classList).toContain('btn-outline-secondary');
      expect(fixture.nativeElement.querySelectorAll('.modal-footer [autofocus]')).toHaveLength(1);
    });
  });

  // Del opened the dialog, so Del again deletes without reaching for the mouse.
  describe('Del key', () => {
    const press = (init: KeyboardEventInit) =>
      document.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, ...init }));

    it('deletes, keeping the remove-files choice', () => {
      component.deleteForm.get('removeFiles')?.setValue(true);
      press({ code: 'Delete', key: 'Delete' });
      expect(mockActiveModal.close).toHaveBeenCalledWith({ removeFiles: true });
    });

    // The list listens on window for Del: the same key must not open a new dialog once this closes.
    it('keeps the Del it used from reaching the list', () => {
      const onWindow = vi.fn();
      window.addEventListener('keyup', onWindow);
      press({ code: 'Delete', key: 'Delete' });
      window.removeEventListener('keyup', onWindow);
      expect(mockActiveModal.close).toHaveBeenCalled();
      expect(onWindow).not.toHaveBeenCalled();
    });

    it('lets other keys through', () => {
      const onWindow = vi.fn();
      window.addEventListener('keyup', onWindow);
      press({ code: 'KeyA', key: 'a' });
      window.removeEventListener('keyup', onWindow);
      expect(onWindow).toHaveBeenCalled();
    });

    it('deletes on Shift+Del too', () => {
      press({ code: 'Delete', key: 'Delete', shiftKey: true });
      expect(mockActiveModal.close).toHaveBeenCalledWith({ removeFiles: false });
    });

    it('ignores Ctrl+Del and other keys', () => {
      press({ code: 'Delete', key: 'Delete', ctrlKey: true });
      press({ code: 'Backspace', key: 'Backspace' });
      expect(mockActiveModal.close).not.toHaveBeenCalled();
    });

    it('tells assistive tech about the shortcut', () => {
      const button = fixture.nativeElement.querySelector('.modal-footer .btn-danger');
      expect(button.getAttribute('aria-keyshortcuts')).toBe('Delete');
    });
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
