import { NO_ERRORS_SCHEMA, computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PlatformService } from '../../../services/platform.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListGrid } from './torrent-list-grid';

const DEFAULT_SETTINGS = {
  columnState: [{ colId: 'size', hide: false, width: 77 }],
  pagination: true,
  animateRows: true,
  animateColumns: true,
  rowDoubleClickAction: 'DETAILS' as const,
  pausePollingOnModal: false,
  view: 'grid' as const,
};

describe('TorrentListGrid', () => {
  const isPhone = signal(false);
  const isTouch = signal(false);
  let component: TorrentListGrid;
  let fixture: ComponentFixture<TorrentListGrid>;

  let gridSettingsMock: {
    asObservable: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  const saved = vi.fn();
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    isPhone.set(false);
    isTouch.set(false);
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
        { provide: TorrentListGridSettingsService, useValue: gridSettingsMock },
        {
          provide: PlatformService,
          useValue: {
            isPhone,
            isTouch,
            formFactor: computed(() => (isPhone() ? 'phone' : 'desktop')),
          },
        },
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
      ['#animateRows', '#animateColumns', '#pagination', '#compactRows'].filter((selector) =>
        fixture.nativeElement.querySelector(selector.replace(/^#(.*)/, '[inputid="$1"]')),
      );

    it('shows them in grid view', () => {
      expect(gridOnly()).toHaveLength(4);
    });

    it('hides pagination, animate and compact options in cards view', () => {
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
  });

  it('a failed save puts the options back', async () => {
    gridSettingsMock.update.mockRejectedValueOnce(new Error('disk full'));

    component.torrentListGridForm.controls.view.setValue('cards');
    await flush();
    fixture.detectChanges();

    expect(component.torrentListGridForm.controls.view.value).toBe('grid');
    expect(fixture.nativeElement.querySelector('[inputid="animateRows"]')).not.toBeNull();
  });

  it('saves the column animation and leaves the columns to the list', async () => {
    component.torrentListGridForm.controls.animateColumns.setValue(false);
    await flush();

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({
        animateColumns: false,
        columnState: DEFAULT_SETTINGS.columnState,
      }),
    );
  });
});
