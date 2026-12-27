import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommandBusService } from '../../../services/command-bus.service';
import { FilterService } from '../../../services/filter.service';
import { PlatformService } from '../../../services/platform.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { TorrentStoreService } from '../../../services/torrent-store.service';
import { ButtonBar } from './button-bar';

describe('ButtonBar', () => {
  let component: ButtonBar;
  let fixture: ComponentFixture<ButtonBar>;

  let commandBusMock: { emit: ReturnType<typeof vi.fn> };
  let filterMock: {
    setSearch: ReturnType<typeof vi.fn>;
    clearSearch: ReturnType<typeof vi.fn>;
    external: ReturnType<typeof signal<{ search: string }>>;
  };
  let selectionMock: { selected: ReturnType<typeof signal<any[]>> };
  let torrentStoreMock: { totalCount: ReturnType<typeof signal<number>> };

  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(async () => {
    commandBusMock = { emit: vi.fn() };
    filterMock = {
      setSearch: vi.fn(),
      clearSearch: vi.fn(),
      external: signal({ search: '' }),
    };
    selectionMock = { selected: signal([]) };
    torrentStoreMock = { totalCount: signal(0) };

    await TestBed.configureTestingModule({
      imports: [ButtonBar],
      providers: [
        { provide: CommandBusService, useValue: commandBusMock },
        { provide: FilterService, useValue: filterMock },
        { provide: SelectionStoreService, useValue: selectionMock },
        { provide: TorrentStoreService, useValue: torrentStoreMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ButtonBar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('hasSelection', () => {
    it('should be false when nothing is selected', () => {
      selectionMock.selected.set([]);
      expect(component.hasSelection()).toBe(false);
    });

    it('should be true when at least one torrent is selected', () => {
      selectionMock.selected.set([{ hash: 'a' }] as any);
      expect(component.hasSelection()).toBe(true);
    });
  });

  describe('trackBy', () => {
    it('should return a:id for action entries', () => {
      expect(component.trackBy(0, { kind: 'action', id: 'control.resume' } as any)).toBe(
        'a:control.resume',
      );
    });

    it('should return d:index for divider entries', () => {
      expect(component.trackBy(3, { kind: 'divider' } as any)).toBe('d:3');
    });
  });

  describe('entries', () => {
    it('ends with the queue buttons; Settings is its own entry', () => {
      const ids = component.entries().map((e) => (e.kind === 'action' ? e.id : e.kind));
      expect(ids.slice(-1)).toEqual(['queue.moveBottom']);
      expect(ids).not.toContain('settings.open');
      expect(component.settingsEntry.id).toBe('settings.open');
    });

    it('marks the queue buttons and their divider for the narrow layout', () => {
      const queue = fixture.nativeElement.querySelectorAll('.bb-toolbar__left .bb-toolbar__queue');
      expect(queue.length).toBe(5);
    });

    // The action group clips what does not fit; Settings must never be clipped away.
    it('renders Settings outside the clipped action group, before the search', () => {
      const el: HTMLElement = fixture.nativeElement;
      const settings = el.querySelector('[data-testid="toolbar-settings"]') as HTMLElement;
      const search = el.querySelector('.bb-toolbar__search') as HTMLElement;
      expect(settings).toBeTruthy();
      expect(settings.closest('.bb-toolbar__left')).toBeNull();
      expect(
        settings.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('clicking Settings emits the settings command', () => {
      (
        fixture.nativeElement.querySelector('[data-testid="toolbar-settings"]') as HTMLElement
      ).click();
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS' });
    });

    it('has no settings or manage menus', () => {
      const ids = component.entries().map((e) => (e.kind === 'action' ? e.id : e.kind));
      expect(ids.filter((id) => id.startsWith('manage.') || id === 'qb-settings.open')).toEqual([]);
    });
  });

  describe('Add', () => {
    const render = (localFileSystem = true) => {
      vi.spyOn(TestBed.inject(PlatformService), 'can').mockReturnValue(localFileSystem);
      const f = TestBed.createComponent(ButtonBar);
      f.detectChanges();
      return f.nativeElement as HTMLElement;
    };
    const items = (root: HTMLElement) =>
      [...root.querySelectorAll<HTMLElement>('[data-testid^="add-mode-"]')].map((item) =>
        item.dataset['testid']!.replace('add-mode-', ''),
      );

    it('opens the file dialog', () => {
      render().querySelector<HTMLElement>('.bb-tool--primary')!.click();
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'file' });
    });

    it('has a labelled menu next to it with every input type', () => {
      const root = render();
      expect(items(root)).toEqual(['file', 'link', 'folder']);
      expect(root.querySelector('[data-testid="add-menu"]')!.getAttribute('aria-label')).toBe(
        'pages.main.button-bar.add-menu',
      );
    });

    it.each(['file', 'link', 'folder'])('the %s item opens its dialog', (mode) => {
      render().querySelector<HTMLElement>(`[data-testid="add-mode-${mode}"]`)!.click();
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode });
    });

    it('offers no folder without a local file system', () => {
      expect(items(render(false))).toEqual(['file', 'link']);
    });
  });

  describe('search field', () => {
    // "Clear all filters" in the sidebar empties the search in the filter: the field follows it.
    it('empties when the search is cleared elsewhere', () => {
      component.searchForm.get('search')?.setValue('hello');
      filterMock.external.set({ search: 'hello' });
      fixture.detectChanges();

      filterMock.external.set({ search: '' });
      fixture.detectChanges();

      expect(component.searchForm.get('search')?.value).toBe('');
    });

    it('searches again for the same text typed after a clear elsewhere', () => {
      vi.useFakeTimers();
      try {
        component.searchForm.get('search')?.setValue('linux');
        vi.advanceTimersByTime(600);
        filterMock.external.set({ search: 'linux' });
        fixture.detectChanges();
        filterMock.external.set({ search: '' });
        fixture.detectChanges();
        filterMock.setSearch.mockClear();

        component.searchForm.get('search')?.setValue('linux');
        vi.advanceTimersByTime(600);

        expect(filterMock.setSearch).toHaveBeenLastCalledWith('linux');
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps what is being typed, trailing space included, when it matches the search', () => {
      component.searchForm.get('search')?.setValue('linux ');
      filterMock.external.set({ search: 'linux' });
      fixture.detectChanges();

      expect(component.searchForm.get('search')?.value).toBe('linux ');
    });
  });

  describe('clearSearchField', () => {
    it('should reset the search form control to empty', () => {
      component.searchForm.get('search')?.setValue('hello');
      component.clearSearchField();
      expect(component.searchForm.get('search')?.value).toBe('');
    });

    it('should call filterService.clearSearch', () => {
      component.clearSearchField();
      expect(filterMock.clearSearch).toHaveBeenCalled();
    });
  });

  describe('onClick', () => {
    it('should emit TORRENT_RESUME for control.resume', () => {
      component.onClick('control.resume');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'TORRENT_RESUME' });
    });

    it('should emit TORRENT_PAUSE for control.pause', () => {
      component.onClick('control.pause');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'TORRENT_PAUSE' });
    });

    it('should emit TORRENT_RESUME_ALL for control.resumeAll', () => {
      component.onClick('control.resumeAll');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'TORRENT_RESUME_ALL' });
    });

    it('should emit TORRENT_PAUSE_ALL for control.pauseAll', () => {
      component.onClick('control.pauseAll');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'TORRENT_PAUSE_ALL' });
    });

    it('should emit UI_OPEN_SETTINGS for settings.open', () => {
      component.onClick('settings.open');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_OPEN_SETTINGS' });
    });

    it('should emit UI_ADD_TORRENT for new.addTorrent', () => {
      component.onClick('new.addTorrent');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'UI_ADD_TORRENT', mode: 'file' });
    });

    it('should emit QUEUE_MOVE_TOP for queue.moveTop', () => {
      component.onClick('queue.moveTop');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'QUEUE_MOVE_TOP' });
    });

    it('should emit QUEUE_MOVE_UP for queue.moveUp', () => {
      component.onClick('queue.moveUp');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'QUEUE_MOVE_UP' });
    });

    it('should emit QUEUE_MOVE_DOWN for queue.moveDown', () => {
      component.onClick('queue.moveDown');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'QUEUE_MOVE_DOWN' });
    });

    it('should emit QUEUE_MOVE_BOTTOM for queue.moveBottom', () => {
      component.onClick('queue.moveBottom');
      expect(commandBusMock.emit).toHaveBeenCalledWith({ type: 'QUEUE_MOVE_BOTTOM' });
    });

    it('should emit UI_TORRENT_DELETE_REQUEST with defaultRemoveFiles false by default', () => {
      component.onClick('delete.deleteTorrent');
      expect(commandBusMock.emit).toHaveBeenCalledWith({
        type: 'UI_TORRENT_DELETE_REQUEST',
        defaultRemoveFiles: false,
      });
    });

    it('should throw for an unknown action id', () => {
      expect(() => component.onClick('unknown.action')).toThrow();
    });
  });
});
