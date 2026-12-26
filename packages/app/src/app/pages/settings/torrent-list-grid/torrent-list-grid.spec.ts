import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DEFAULT_TORRENT_LIST_GRID_SETTINGS } from '../../../models/torrent-list-grid.model';
import { PlatformService } from '../../../services/platform.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { SettingsStateService } from '../settings-state.service';
import { TorrentListGrid } from './torrent-list-grid';

const DEFAULT_SETTINGS = {
  columnState: [],
  pagination: true,
  animateRows: true,
  rowDoubleClickAction: 'DETAILS' as const,
  pausePollingOnModal: false,
  view: 'grid' as const,
};

describe('TorrentListGrid', () => {
  const isPhone = signal(false);
  const isTouch = signal(false);
  let component: TorrentListGrid;
  let fixture: ComponentFixture<TorrentListGrid>;

  let stateServiceMock: { registerPaneActions: ReturnType<typeof vi.fn> };
  let gridSettingsMock: {
    asObservable: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  const saved = vi.fn();
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    isPhone.set(false);
    isTouch.set(false);
    stateServiceMock = { registerPaneActions: vi.fn() };
    saved.mockReset();
    gridSettingsMock = {
      asObservable: vi.fn().mockReturnValue(of(DEFAULT_SETTINGS)),
      update: vi.fn((mutate) => {
        saved(mutate(DEFAULT_SETTINGS));
        return Promise.resolve();
      }),
    };

    await TestBed.configureTestingModule({
      imports: [TorrentListGrid],
      providers: [
        { provide: SettingsStateService, useValue: stateServiceMock },
        { provide: TorrentListGridSettingsService, useValue: gridSettingsMock },
        { provide: PlatformService, useValue: { isPhone, isTouch } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(TorrentListGrid);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialise pausePollingOnModal form control to false from settings', () => {
    expect(component.torrentListGridForm.get('pausePollingOnModal')?.value).toBe(false);
  });

  describe('view choice', () => {
    const choice = () => fixture.nativeElement.querySelector('[data-testid="view-choice"]');

    it('shows the Grid/Cards choice and saves it', async () => {
      expect(choice()).not.toBeNull();
      component.torrentListGridForm.controls.view.setValue('cards');
      await flush();

      expect(saved).toHaveBeenCalledWith(expect.objectContaining({ view: 'cards' }));
    });

    it('hides the choice on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(choice()).toBeNull();
    });

    it('restores the grid as the default view', () => {
      component.torrentListGridForm.controls.view.setValue('cards');
      component.restoreDefaults();
      expect(component.torrentListGridForm.controls.view.value).toBe('grid');
    });
  });

  describe('double click behavior', () => {
    const block = () => fixture.nativeElement.querySelector('[data-testid="row-double-click"]');

    it('shows the choice with a note that a tap opens the details on a touch screen', () => {
      expect(block()).not.toBeNull();
      expect(block().textContent).toContain(
        'pages.settings.tab.torrent-list-grid.torrent-list-grid-form.row-double-click.touch-note',
      );
    });

    it('hides the whole choice on a touch device, where a tap opens the details', () => {
      isTouch.set(true);
      fixture.detectChanges();
      expect(block()).toBeNull();
    });
  });

  describe('grid-only options', () => {
    const gridOnly = () =>
      ['#animateRows', '#pagination', '#compactRows', '.column-drop-list'].filter((selector) =>
        fixture.nativeElement.querySelector(selector.replace(/^#(.*)/, '[inputid="$1"]')),
      );

    it('shows them in grid view', () => {
      expect(gridOnly()).toHaveLength(4);
    });

    it('hides column, pagination, animate and compact options in cards view', () => {
      component.torrentListGridForm.controls.view.setValue('cards');
      fixture.detectChanges();

      expect(gridOnly()).toEqual([]);
    });

    it('hides grid-only options on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();

      expect(gridOnly()).toEqual([]);
    });
  });

  describe('drop', () => {
    it('should reorder orderedColumns when an item is moved', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
        { value: 'progress', label: 'Progress' },
      ]);
      component.drop({ previousIndex: 0, currentIndex: 2 } as any);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids[0]).toBe('size');
      expect(ids[1]).toBe('progress');
      expect(ids[2]).toBe('name');
    });

    it('saves the new order after a drop', async () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.drop({ previousIndex: 0, currentIndex: 1 } as any);
      await flush();
      expect(saved).toHaveBeenCalled();
    });
  });

  describe('card sort default', () => {
    const control = () => fixture.nativeElement.querySelector('[data-testid="card-sort-default"]');

    it('shows in cards view and on phone, not in grid view', () => {
      expect(control()).toBeNull();

      component.torrentListGridForm.controls.view.setValue('cards');
      fixture.detectChanges();
      expect(control()).not.toBeNull();

      component.torrentListGridForm.controls.view.setValue('grid');
      isPhone.set(true);
      fixture.detectChanges();
      expect(control()).not.toBeNull();
    });

    it('saves the chosen key and direction as the shared list sort', async () => {
      component.sortForm.setValue({ key: 'name', desc: false });
      await flush();

      expect(saved).toHaveBeenCalledWith(
        expect.objectContaining({ listSort: { key: 'name', desc: false } }),
      );
    });

    it('restores newest first', () => {
      component.sortForm.setValue({ key: 'size', desc: false });
      component.restoreDefaults();
      expect(component.sortForm.getRawValue()).toEqual({ key: 'added_on', desc: true });
    });
  });

  it('a failed save puts the column order back', async () => {
    component.columns.set([
      { value: 'name', label: 'Name' },
      { value: 'size', label: 'Size' },
    ]);
    component.torrentListGridForm.controls.columns.setValue(['name', 'size']);
    await flush();
    gridSettingsMock.update.mockRejectedValueOnce(new Error('disk full'));

    component.moveDown(0);
    await flush();

    expect(component.orderedColumns().map((c) => c.value)).toEqual(['name', 'size']);
  });

  describe('moveUp', () => {
    it('should swap the item with its predecessor', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
        { value: 'progress', label: 'Progress' },
      ]);
      component.moveUp(1);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['size', 'name', 'progress']);
    });

    it('should be a no-op at the first index', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveUp(0);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
    });

    it('should be a no-op for an out-of-range index', async () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveUp(5);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
      await flush();
      expect(saved).not.toHaveBeenCalled();
    });

    it('saves the change', async () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveUp(1);
      await flush();
      expect(saved).toHaveBeenCalled();
    });
  });

  describe('moveDown', () => {
    it('should swap the item with its successor', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
        { value: 'progress', label: 'Progress' },
      ]);
      component.moveDown(0);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['size', 'name', 'progress']);
    });

    it('should be a no-op at the last index', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveDown(1);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
    });

    it('saves the change', async () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveDown(0);
      await flush();
      expect(saved).toHaveBeenCalled();
    });
  });

  describe('moveToTop', () => {
    it('should move the item to the front', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
        { value: 'progress', label: 'Progress' },
      ]);
      component.moveToTop(2);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['progress', 'name', 'size']);
    });

    it('should be a no-op at the first index', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveToTop(0);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
    });

    it('should be a no-op for an out-of-range index', async () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveToTop(5);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
      await flush();
      expect(saved).not.toHaveBeenCalled();
    });
  });

  describe('moveToBottom', () => {
    it('should move the item to the end', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
        { value: 'progress', label: 'Progress' },
      ]);
      component.moveToBottom(0);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['size', 'progress', 'name']);
    });

    it('should be a no-op at the last index', () => {
      component.orderedColumns.set([
        { value: 'name', label: 'Name' },
        { value: 'size', label: 'Size' },
      ]);
      component.moveToBottom(1);
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name', 'size']);
    });
  });

  describe('restoreDefaults', () => {
    it('should restore the default visible columns and their order', () => {
      component.orderedColumns.set([
        { value: 'size', label: 'Size' },
        { value: 'name', label: 'Name' },
      ]);
      component.restoreDefaults();
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(DEFAULT_TORRENT_LIST_GRID_SETTINGS.columnState);
    });

    it('should sync the columns form control to the default ids', () => {
      component.restoreDefaults();
      expect(component.torrentListGridForm.get('columns')?.value).toEqual(
        DEFAULT_TORRENT_LIST_GRID_SETTINGS.columnState,
      );
    });

    it('should also restore the other options to their defaults', () => {
      component.torrentListGridForm.patchValue({
        pagination: true,
        animateRows: false,
        compactRows: true,
        pausePollingOnModal: true,
        rowDoubleClickAction: 'PAUSE' as never,
      });

      component.restoreDefaults();

      expect(component.torrentListGridForm.getRawValue()).toMatchObject({
        pagination: DEFAULT_TORRENT_LIST_GRID_SETTINGS.pagination,
        animateRows: DEFAULT_TORRENT_LIST_GRID_SETTINGS.animateRows,
        compactRows: DEFAULT_TORRENT_LIST_GRID_SETTINGS.compactRows,
        pausePollingOnModal: DEFAULT_TORRENT_LIST_GRID_SETTINGS.pausePollingOnModal,
        rowDoubleClickAction: DEFAULT_TORRENT_LIST_GRID_SETTINGS.rowDoubleClickAction,
      });
    });

    it('should register restore defaults with the settings state', () => {
      expect(stateServiceMock.registerPaneActions).toHaveBeenCalledWith('torrent-list', {
        restoreDefaults: expect.any(Function),
      });
    });

    it('saves the change', async () => {
      component.restoreDefaults();
      await flush();
      expect(saved).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should drop the column id from the columns form control', () => {
      component.torrentListGridForm.patchValue({ columns: ['name', 'size', 'progress'] });
      component.remove('size');
      expect(component.torrentListGridForm.get('columns')?.value).toEqual(['name', 'progress']);
    });

    it('should remove the column from orderedColumns via the existing picker sync', () => {
      component.torrentListGridForm.patchValue({ columns: ['name', 'size'] });
      component.remove('size');
      const ids = component.orderedColumns().map((c) => c.value);
      expect(ids).toEqual(['name']);
    });

    it('saves after removing a column', async () => {
      component.torrentListGridForm.patchValue({ columns: ['name', 'size'] });
      component.remove('size');
      await flush();
      expect(saved).toHaveBeenCalled();
    });
  });
});
