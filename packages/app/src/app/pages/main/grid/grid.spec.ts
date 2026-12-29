import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { GRID_DARK_THEME, GRID_LIGHT_THEME } from '../../../app.const';
import { BackService } from '../../../services/back.service';
import { CommandBusService } from '../../../services/command-bus.service';
import { ContextMenuService } from '../../../services/context-menu.service';
import { DateFormatService } from '../../../services/date-format.service';
import { ElectronService } from '../../../services/electron.service';
import { FilterService, GRID_FILTER_INITIAL } from '../../../services/filter.service';
import { GridStateService } from '../../../services/grid-state.service';
import { GridViewStoreService } from '../../../services/grid-view-store.service';
import { PlatformService } from '../../../services/platform.service';
import { QbPollingService } from '../../../services/qb-polling.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { ThemeService } from '../../../services/theme.service';
import { TorrentListGridSettingsService } from '../../../services/torrent-list-grid.settings.service';
import { TorrentListStateService } from '../../../services/torrent-list-state.service';
import { UiFormatService } from '../../../services/ui-format.service';
import { GridContextMenuService } from './context-menu/grid-context-menu.service';
import { Grid } from './grid';
import { GridInlineEditService } from './grid-inline-edit.service';
import { GridKeyboardNavService } from './grid-keyboard-nav.service';
import { GridPinService } from './grid-pin.service';

describe('Grid', () => {
  const isTouch = signal(false);
  let component: Grid;
  let fixture: ComponentFixture<Grid>;
  let commandsSubject: Subject<any>;

  let keyboardNavServiceMock: {
    onKeyUp: ReturnType<typeof vi.fn>;
    onKeyDown: ReturnType<typeof vi.fn>;
    init: ReturnType<typeof vi.fn>;
  };
  let themeServiceMock: { effectiveMode: ReturnType<typeof signal<'dark' | 'light'>> };
  let dateFormatServiceMock: {
    resolved: ReturnType<typeof signal<{ pattern: string; locale: string }>>;
  };
  let gridStateServiceMock: Record<
    'restore' | 'save' | 'columnState' | 'isOwn',
    ReturnType<typeof vi.fn>
  >;
  let gridPinServiceMock: {
    init: ReturnType<typeof vi.fn>;
    applyPinnedState: ReturnType<typeof vi.fn>;
    getPinnedTopHashes: ReturnType<typeof vi.fn>;
    getPinnedBottomHashes: ReturnType<typeof vi.fn>;
  };
  let gridContextMenuServiceMock: {
    buildTorrentMenu: ReturnType<typeof vi.fn>;
    buildHeaderMenu: ReturnType<typeof vi.fn>;
  };
  let selectionStoreMock: {
    selected: ReturnType<typeof signal>;
    setByHashes: ReturnType<typeof vi.fn>;
    toggleByHash: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  let contextMenuServiceMock: Record<'open' | 'openAt', ReturnType<typeof vi.fn>>;
  let settings$: Subject<unknown>;
  let listStateMock: {
    syncFromGrid: ReturnType<typeof vi.fn>;
    selectionMode: ReturnType<typeof signal<boolean>>;
  };

  beforeEach(async () => {
    commandsSubject = new Subject<any>();
    settings$ = new Subject<unknown>();
    listStateMock = { syncFromGrid: vi.fn(), selectionMode: signal(false) };

    keyboardNavServiceMock = {
      onKeyUp: vi.fn(),
      onKeyDown: vi.fn(),
      init: vi.fn(),
    };

    themeServiceMock = { effectiveMode: signal<'dark' | 'light'>('dark') };

    dateFormatServiceMock = { resolved: signal({ pattern: 'yyyy-MM-dd HH:mm', locale: 'en-US' }) };

    gridStateServiceMock = {
      restore: vi.fn().mockResolvedValue(undefined),
      save: vi.fn().mockResolvedValue(undefined),
      columnState: vi.fn((api) => api.getColumnState()),
      isOwn: vi.fn().mockReturnValue(false),
    };

    gridPinServiceMock = {
      init: vi.fn(),
      applyPinnedState: vi.fn(),
      getPinnedTopHashes: vi.fn().mockReturnValue([]),
      getPinnedBottomHashes: vi.fn().mockReturnValue([]),
    };

    selectionStoreMock = {
      selected: signal([]),
      setByHashes: vi.fn(),
      toggleByHash: vi.fn(),
      clear: vi.fn(),
    };
    contextMenuServiceMock = { open: vi.fn(), openAt: vi.fn() };
    gridContextMenuServiceMock = {
      buildTorrentMenu: vi.fn().mockResolvedValue([]),
      buildHeaderMenu: vi.fn().mockReturnValue([]),
    };

    await TestBed.configureTestingModule({
      imports: [Grid],
      providers: [
        { provide: SelectionStoreService, useValue: selectionStoreMock },
        {
          provide: FilterService,
          useValue: {
            external: signal(GRID_FILTER_INITIAL.external),
            columns: signal(GRID_FILTER_INITIAL.columns),
            setColumnModel: vi.fn(),
          },
        },
        { provide: ContextMenuService, useValue: contextMenuServiceMock },
        { provide: ThemeService, useValue: themeServiceMock },
        { provide: DateFormatService, useValue: dateFormatServiceMock },
        {
          provide: UiFormatService,
          useValue: {
            fileSize: vi.fn(),
            fileSizePerSecond: vi.fn(),
            ratio: vi.fn(),
            duration: vi.fn(),
            durationSeconds: vi.fn(),
            localTimestamp: vi.fn(),
            ratioLimit: vi.fn(),
            timeLimit: vi.fn(),
          },
        },
        { provide: GridViewStoreService, useValue: { filteredCount: signal(0) } },
        {
          provide: CommandBusService,
          useValue: { emit: vi.fn(), commands$: commandsSubject.asObservable() },
        },
        {
          provide: TorrentListGridSettingsService,
          useValue: { asObservable: vi.fn().mockReturnValue(settings$.asObservable()) },
        },
        { provide: ElectronService, useValue: { openPath: vi.fn() } },
        { provide: TorrentListStateService, useValue: listStateMock },
        {
          provide: PlatformService,
          useValue: { isTouch, isPhone: signal(false), formFactor: signal('desktop') },
        },
        {
          provide: QbPollingService,
          useValue: { pause: vi.fn().mockReturnValue(Symbol()), resume: vi.fn() },
        },
        {
          provide: TranslateService,
          useValue: {
            instant: vi.fn().mockReturnValue(''),
            currentLang: 'en',
            translate: vi.fn(() => signal('')),
            onLangChange: new Subject(),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(Grid, {
        set: {
          providers: [
            { provide: GridStateService, useValue: gridStateServiceMock },
            { provide: GridContextMenuService, useValue: gridContextMenuServiceMock },
            { provide: GridKeyboardNavService, useValue: keyboardNavServiceMock },
            { provide: GridPinService, useValue: gridPinServiceMock },
            {
              provide: GridInlineEditService,
              useValue: { applyEditableState: vi.fn(), handleCellValueChanged: vi.fn() },
            },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(Grid);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // Like the cards: a selection left behind would be exported or acted on from places where
  // nobody can see it.
  it('clears the selection when the grid goes away', () => {
    fixture.destroy();

    expect(selectionStoreMock.clear).toHaveBeenCalled();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the column panel and closes it with the back button', () => {
    const panel = () => fixture.nativeElement.querySelector('app-column-panel');
    expect(panel()).toBeNull();

    const api = {
      getDisplayNameForColumn: vi.fn(),
      getAllDisplayedColumns: () => [],
      getColumns: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      isDestroyed: () => false,
    };
    (component as any).api = api;
    const event = { api, column: { getId: () => 'name' } };
    (component.gridOptions.onColumnHeaderContextMenu as any)(event);
    gridContextMenuServiceMock.buildHeaderMenu.mock.calls[0][1]();
    fixture.detectChanges();
    expect(panel()).not.toBeNull();

    TestBed.inject(BackService).back();
    fixture.detectChanges();
    expect(panel()).toBeNull();
  });

  it('brings back the last column when it is dragged out of the grid', () => {
    const column = {};
    const api = { getAllDisplayedColumns: () => [] as unknown[], setColumnsVisible: vi.fn() };
    const hide = () => (component.gridOptions.onColumnVisible as any)({ api, columns: [column] });
    hide();
    expect(api.setColumnsVisible).toHaveBeenCalledWith([column], true);

    api.setColumnsVisible.mockClear();
    api.getAllDisplayedColumns = () => [{}];
    hide();
    expect(api.setColumnsVisible).not.toHaveBeenCalled();
  });

  describe('touch: tap and long press, as the phone cards', () => {
    const commandBus = () =>
      TestBed.inject(CommandBusService) as unknown as { emit: ReturnType<typeof vi.fn> };
    const longPressRow = (hash: string) => {
      const host = fixture.nativeElement.querySelector('ag-grid-angular') as HTMLElement;
      const row = document.createElement('div');
      row.className = 'ag-row';
      row.setAttribute('row-id', hash);
      const cell = document.createElement('span');
      row.appendChild(cell);
      host.appendChild(row);
      const menu = vi.fn();
      host.addEventListener('contextmenu', menu);
      cell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
      vi.advanceTimersByTime(800);
      return menu;
    };
    const rowClick = (hash: string) =>
      (component as any).handleRowClick({ data: { hash }, event: new MouseEvent('click') });

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      vi.useRealTimers();
      isTouch.set(false);
    });

    it('a long press selects the row and opens no context menu', () => {
      isTouch.set(true);
      fixture.detectChanges();
      const menu = longPressRow('h1');
      expect(selectionStoreMock.setByHashes).toHaveBeenCalledWith(['h1']);
      expect(menu).not.toHaveBeenCalled();
    });

    it('a long press on a header opens its menu', () => {
      isTouch.set(true);
      fixture.detectChanges();
      const column = {};
      (component as any).api = { getColumn: vi.fn().mockReturnValue(column) };
      const header = document.createElement('div');
      header.className = 'ag-header-cell';
      header.setAttribute('col-id', 'size');

      component.onLongPress({ target: header, clientX: 5, clientY: 6 } as unknown as MouseEvent);

      expect((component as any).api.getColumn).toHaveBeenCalledWith('size');
      expect(contextMenuServiceMock.openAt).toHaveBeenCalledWith(5, 6, { items: [] });
      expect(selectionStoreMock.setByHashes).not.toHaveBeenCalled();
    });

    it('a long press in selection mode toggles the row', () => {
      isTouch.set(true);
      listStateMock.selectionMode.set(true);
      fixture.detectChanges();
      longPressRow('h2');
      expect(selectionStoreMock.toggleByHash).toHaveBeenCalledWith('h2');
      expect(selectionStoreMock.setByHashes).not.toHaveBeenCalled();
    });

    it('a long press does nothing with a mouse', () => {
      longPressRow('h1');
      expect(selectionStoreMock.setByHashes).not.toHaveBeenCalled();
    });

    it('a tap opens the details, or toggles the row in selection mode', () => {
      isTouch.set(true);
      rowClick('h1');
      expect(commandBus().emit).toHaveBeenCalledWith({
        type: 'UI_OPEN_TORRENT_DETAILS',
        hash: 'h1',
      });
      commandBus().emit.mockClear();
      listStateMock.selectionMode.set(true);
      rowClick('h1');
      expect(selectionStoreMock.toggleByHash).toHaveBeenCalledWith('h1');
      expect(commandBus().emit).not.toHaveBeenCalled();
    });

    it('a mouse click is left to the grid', () => {
      rowClick('h1');
      expect(commandBus().emit).not.toHaveBeenCalled();
      expect(selectionStoreMock.toggleByHash).not.toHaveBeenCalled();
    });

    it('a double tap runs no double click action', async () => {
      isTouch.set(true);
      (
        TestBed.inject(TorrentListGridSettingsService).asObservable as ReturnType<typeof vi.fn>
      ).mockReturnValue(of({ rowDoubleClickAction: 'DETAILS' }));
      await (component as any).handleRowDoubleClick({ data: { hash: 'h1' } });
      expect(commandBus().emit).not.toHaveBeenCalled();
    });

    it('the context menu a touch browser raises on a long press is not opened', async () => {
      isTouch.set(true);
      await (component as any).handleCellRightClick({
        data: { hash: 'h1' },
        event: new MouseEvent('contextmenu'),
        value: 'x',
        colDef: { headerName: 'Name' },
        node: {},
      });
      expect(contextMenuServiceMock.open).not.toHaveBeenCalled();
    });

    it('Ctrl+A leaves out the rows that a filter hides', () => {
      expect(component.gridOptions.rowSelection).toMatchObject({ selectAll: 'filtered' });
    });

    it('a tap does not select through the grid on touch, a click does with a mouse', () => {
      expect(component.gridOptions.rowSelection).toMatchObject({
        enableClickSelection: 'enableSelection',
      });
      isTouch.set(true);
      const touchGrid = TestBed.createComponent(Grid).componentInstance;
      expect(touchGrid.gridOptions.rowSelection).toMatchObject({ enableClickSelection: false });
    });
  });

  describe('list sort sync', () => {
    const fakeApi = (columns: object[]) => ({
      getColumnState: vi.fn().mockReturnValue(columns),
      applyColumnState: vi.fn(),
      setGridOption: vi.fn(),
    });

    it('sorting the grid by size updates the list sort', () => {
      const api = fakeApi([
        { colId: 'name', sort: 'asc', sortIndex: 1 },
        { colId: 'size', sort: 'desc', sortIndex: 0 },
      ]);
      component.gridOptions.onSortChanged!({ api } as never);
      expect(listStateMock.syncFromGrid).toHaveBeenCalledWith('size', 'desc', expect.any(Array));
    });

    it('a cleared grid sort is not synced', () => {
      component.gridOptions.onSortChanged!({ api: fakeApi([{ colId: 'name' }]) } as never);
      expect(listStateMock.syncFromGrid).not.toHaveBeenCalled();
    });

    it('a list sort change sorts the grid column', () => {
      const api = fakeApi([]);
      (component as unknown as { api: unknown }).api = api;
      const columnState = [{ colId: 'name', sort: 'asc' }];
      settings$.next({ columnState: null });
      settings$.next({ columnState, pinnedTopHashes: [], pinnedBottomHashes: [] });
      expect(api.applyColumnState).toHaveBeenCalledWith({ state: columnState, applyOrder: true });
    });
  });

  it('currentTheme should return dark theme when effectiveMode is dark', () => {
    themeServiceMock.effectiveMode.set('dark');
    expect(component.currentTheme()).toBe(GRID_DARK_THEME);
  });

  it('currentTheme should return light theme when effectiveMode is light', () => {
    themeServiceMock.effectiveMode.set('light');
    expect(component.currentTheme()).toBe(GRID_LIGHT_THEME);
  });

  it('theme should be the signal from ThemeService.effectiveMode', () => {
    expect(component.theme).toBe(themeServiceMock.effectiveMode);
  });

  it('gridOptions should be defined', () => {
    expect(component.gridOptions).toBeDefined();
  });

  describe('onKeyUp', () => {
    it('should delegate to keyboardNavService.onKeyUp', () => {
      const event = new KeyboardEvent('keyup', { code: 'Delete' });
      component.onKeyUp(event);
      expect(keyboardNavServiceMock.onKeyUp).toHaveBeenCalledWith(event);
    });

    it('should pass the event unchanged', () => {
      const event = new KeyboardEvent('keyup', { code: 'ArrowUp', shiftKey: true });
      component.onKeyUp(event);
      expect(keyboardNavServiceMock.onKeyUp).toHaveBeenCalledWith(event);
    });
  });

  describe('onKeyDown', () => {
    it('should delegate to keyboardNavService.onKeyDown', () => {
      const event = new KeyboardEvent('keydown', { code: 'ArrowDown' });
      component.onKeyDown(event);
      expect(keyboardNavServiceMock.onKeyDown).toHaveBeenCalledWith(event);
    });

    it('should pass the event unchanged', () => {
      const event = new KeyboardEvent('keydown', { code: 'KeyA', ctrlKey: true });
      component.onKeyDown(event);
      expect(keyboardNavServiceMock.onKeyDown).toHaveBeenCalledWith(event);
    });
  });

  describe('deselectRows', () => {
    it('should not throw when api is not yet initialized', () => {
      expect(() => component.deselectRows()).not.toThrow();
    });
  });

  describe('onCellEditingStarted / onCellEditingStopped', () => {
    it('should call qbPollingService.pause() when onCellEditingStarted fires', () => {
      const qbPollingService = TestBed.inject(QbPollingService);
      (component.gridOptions.onCellEditingStarted as () => void)();
      expect(qbPollingService.pause).toHaveBeenCalled();
    });

    it('should call qbPollingService.resume() with the token from pause() when onCellEditingStopped fires', () => {
      const qbPollingService = TestBed.inject(QbPollingService);
      const token = Symbol('test-token');
      (qbPollingService.pause as ReturnType<typeof vi.fn>).mockReturnValue(token);

      (component.gridOptions.onCellEditingStarted as () => void)();
      (component.gridOptions.onCellEditingStopped as () => void)();

      expect(qbPollingService.resume).toHaveBeenCalledWith(token);
    });
  });

  describe('applyGridSettings', () => {
    let mockApi: {
      applyColumnState: ReturnType<typeof vi.fn>;
      setGridOption: ReturnType<typeof vi.fn>;
      getColumnDefs: ReturnType<typeof vi.fn>;
      updateGridOptions: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      mockApi = {
        applyColumnState: vi.fn(),
        setGridOption: vi.fn(),
        getColumnDefs: vi.fn().mockReturnValue([]),
        updateGridOptions: vi.fn(),
      };
      (component as any).api = mockApi;
    });

    it('should call gridInlineEditService.applyEditableState(api, true) when rowDoubleClickAction is INLINE_EDIT', () => {
      const gridInlineEditService = fixture.debugElement.injector.get(GridInlineEditService);
      (component as any).applyGridSettings({ rowDoubleClickAction: 'INLINE_EDIT' });
      expect(gridInlineEditService.applyEditableState).toHaveBeenCalledWith(mockApi, true);
    });

    it('should call gridInlineEditService.applyEditableState(api, false) when rowDoubleClickAction is DETAILS', () => {
      const gridInlineEditService = fixture.debugElement.injector.get(GridInlineEditService);
      (component as any).applyGridSettings({ rowDoubleClickAction: 'DETAILS' });
      expect(gridInlineEditService.applyEditableState).toHaveBeenCalledWith(mockApi, false);
    });

    it('should call gridInlineEditService.applyEditableState(api, false) when rowDoubleClickAction is SAVE_PATH', () => {
      const gridInlineEditService = fixture.debugElement.injector.get(GridInlineEditService);
      (component as any).applyGridSettings({ rowDoubleClickAction: 'SAVE_PATH' });
      expect(gridInlineEditService.applyEditableState).toHaveBeenCalledWith(mockApi, false);
    });

    it('currentTheme should reduce spacing and rowHeight when compactRows is enabled', () => {
      (component as any).applyGridSettings({ compactRows: true });
      const params = (component.currentTheme() as any)._getModeParams()['$default'];
      expect(params.spacing).toBe(4);
      expect(params.rowHeight).toBe(32);
    });

    it('does not take back the columns it saved itself', () => {
      const applyColumnState = vi.spyOn((component as any).api, 'applyColumnState');
      gridStateServiceMock.isOwn.mockReturnValue(true);
      (component as any).applyGridSettings({ columnState: [{ colId: 'name' }] });
      expect(applyColumnState).not.toHaveBeenCalled();

      gridStateServiceMock.isOwn.mockReturnValue(false);
      (component as any).applyGridSettings({ columnState: [{ colId: 'name' }] });
      expect(applyColumnState).toHaveBeenCalled();
    });

    it('animates the columns only when the setting is on', () => {
      const setGridOption = vi.spyOn((component as any).api, 'setGridOption');
      (component as any).applyGridSettings({ animateColumns: true });
      expect(setGridOption).toHaveBeenCalledWith('animateColumnResizing', true);
      expect(setGridOption).toHaveBeenCalledWith('suppressColumnMoveAnimation', false);

      (component as any).applyGridSettings({ animateColumns: false });
      expect(setGridOption).toHaveBeenCalledWith('animateColumnResizing', false);
      expect(setGridOption).toHaveBeenCalledWith('suppressColumnMoveAnimation', true);
    });

    it('currentTheme should return the base theme when compactRows is disabled', () => {
      themeServiceMock.effectiveMode.set('light');
      (component as any).applyGridSettings({ compactRows: true });
      (component as any).applyGridSettings({ compactRows: false });
      expect(component.currentTheme()).toBe(GRID_LIGHT_THEME);
    });
  });

  describe('handleRowDoubleClick', () => {
    it('emits UI_OPEN_DESTINATION with content_path and hash when rowDoubleClickAction is SAVE_PATH', async () => {
      const settingsService = TestBed.inject(TorrentListGridSettingsService);
      (settingsService.asObservable as ReturnType<typeof vi.fn>).mockReturnValue(
        of({ rowDoubleClickAction: 'SAVE_PATH' }),
      );
      const commandBusService = TestBed.inject(CommandBusService);

      await (component as any).handleRowDoubleClick({
        data: { hash: 'abc123', content_path: '/remote/content/path', save_path: '/remote/save' },
      });

      expect(commandBusService.emit).toHaveBeenCalledWith({
        type: 'UI_OPEN_DESTINATION',
        remotePath: '/remote/content/path',
        hash: 'abc123',
      });
    });

    it('does not emit anything when content_path is missing', async () => {
      const settingsService = TestBed.inject(TorrentListGridSettingsService);
      (settingsService.asObservable as ReturnType<typeof vi.fn>).mockReturnValue(
        of({ rowDoubleClickAction: 'SAVE_PATH' }),
      );
      const commandBusService = TestBed.inject(CommandBusService);

      await (component as any).handleRowDoubleClick({
        data: { hash: 'abc123', content_path: '', save_path: '/remote/save' },
      });

      expect(commandBusService.emit).not.toHaveBeenCalled();
    });
  });

  describe('handleCellRightClick', () => {
    it('opens the context menu with the right-clicked cell value and field', async () => {
      await (component as any).handleCellRightClick({
        data: { hash: 'abc123', name: 'My Torrent' },
        node: { rowPinned: null },
        value: 'downloading',
        colDef: { headerName: 'State' },
      });

      expect(gridContextMenuServiceMock.buildTorrentMenu).toHaveBeenCalledWith(
        expect.objectContaining({ cellValue: 'downloading', cellField: 'State' }),
      );
      expect(contextMenuServiceMock.open).toHaveBeenCalled();
    });

    it('selects the right-clicked row when nothing else is selected', async () => {
      await (component as any).handleCellRightClick({
        data: { hash: 'abc123', name: 'My Torrent' },
        node: { rowPinned: null },
        value: 'downloading',
        colDef: { headerName: 'State' },
      });

      expect(selectionStoreMock.setByHashes).toHaveBeenCalledWith(['abc123']);
    });

    it('does nothing when the event has no row data', async () => {
      await (component as any).handleCellRightClick({
        data: undefined,
        node: { rowPinned: null },
        value: 'downloading',
        colDef: { headerName: 'State' },
      });

      expect(gridContextMenuServiceMock.buildTorrentMenu).not.toHaveBeenCalled();
      expect(contextMenuServiceMock.open).not.toHaveBeenCalled();
    });
  });

  describe('UI_SCROLL_TO_TORRENT command', () => {
    it('should call ensureIndexVisible with middle alignment when a known hash is emitted', () => {
      const mockApi = {
        getRowNode: vi.fn().mockReturnValue({ rowIndex: 5 }),
        ensureIndexVisible: vi.fn(),
      };
      (component as any).api = mockApi;

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'abc123' });

      expect(mockApi.getRowNode).toHaveBeenCalledWith('abc123');
      expect(mockApi.ensureIndexVisible).toHaveBeenCalledWith(5, 'middle');
    });

    it('should not call ensureIndexVisible when the row node is not found', () => {
      const mockApi = {
        getRowNode: vi.fn().mockReturnValue(null),
        ensureIndexVisible: vi.fn(),
      };
      (component as any).api = mockApi;

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'unknown' });

      expect(mockApi.ensureIndexVisible).not.toHaveBeenCalled();
    });

    it('should not react to unrelated commands', () => {
      const mockApi = {
        getRowNode: vi.fn(),
        ensureIndexVisible: vi.fn(),
      };
      (component as any).api = mockApi;

      commandsSubject.next({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'abc123' });

      expect(mockApi.getRowNode).not.toHaveBeenCalled();
    });

    it('should call ensureIndexVisible with index 0 when the torrent is the first row', () => {
      const mockApi = {
        getRowNode: vi.fn().mockReturnValue({ rowIndex: 0 }),
        ensureIndexVisible: vi.fn(),
      };
      (component as any).api = mockApi;

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'first' });

      expect(mockApi.ensureIndexVisible).toHaveBeenCalledWith(0, 'middle');
    });

    it('selects the torrent when the list shows it', () => {
      (component as any).api = {
        getRowNode: vi.fn().mockReturnValue({ rowIndex: 5 }),
        ensureIndexVisible: vi.fn(),
      };

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'abc123' });

      expect(selectionStoreMock.setByHashes).toHaveBeenCalledWith(['abc123']);
    });

    it('leaves the selection and the filters alone when a filter hides the torrent', () => {
      const mockApi = {
        getRowNode: vi.fn().mockReturnValue({ rowIndex: null }),
        ensureIndexVisible: vi.fn(),
      };
      (component as any).api = mockApi;

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'abc123' });

      expect(selectionStoreMock.setByHashes).not.toHaveBeenCalled();
      expect(mockApi.ensureIndexVisible).not.toHaveBeenCalled();
    });

    it('should not call ensureIndexVisible when the grid api is not yet initialised', () => {
      // component.api is null by default (grid not yet ready)
      const mockApi = {
        getRowNode: vi.fn(),
        ensureIndexVisible: vi.fn(),
      };

      commandsSubject.next({ type: 'UI_SCROLL_TO_TORRENT', hash: 'abc123' });

      expect(mockApi.ensureIndexVisible).not.toHaveBeenCalled();
    });
  });

  describe('selection hidden by a filter', () => {
    it('deselects selected rows the filter hides, and keeps visible and pinned ones', () => {
      const hidden = { rowIndex: null, rowPinned: null };
      const visible = { rowIndex: 3, rowPinned: null };
      const pinned = { rowIndex: null, rowPinned: 'top' };
      const mockApi = {
        getSelectedNodes: vi.fn().mockReturnValue([hidden, visible, pinned]),
        setNodesSelected: vi.fn(),
      };
      (component as any).api = mockApi;

      (component as any).deselectHiddenRows();

      expect(mockApi.setNodesSelected).toHaveBeenCalledWith({ nodes: [hidden], newValue: false });
    });

    it('does nothing when every selected row is visible', () => {
      const mockApi = {
        getSelectedNodes: vi.fn().mockReturnValue([{ rowIndex: 0, rowPinned: null }]),
        setNodesSelected: vi.fn(),
      };
      (component as any).api = mockApi;

      (component as any).deselectHiddenRows();

      expect(mockApi.setNodesSelected).not.toHaveBeenCalled();
    });
  });

  describe('date format changes', () => {
    it('force-refreshes grid cells when the resolved date format changes', () => {
      // The shared beforeEach above already called fixture.detectChanges(), which runs
      // ngAfterViewInit() once and wires up the subscription under test - reuse that
      // component/fixture rather than creating a second one.
      const refreshCellsSpy = vi.fn();
      (component as any).api = { refreshCells: refreshCellsSpy };

      dateFormatServiceMock.resolved.set({ pattern: 'dd.MM.yyyy HH:mm', locale: 'en-US' });
      fixture.detectChanges();

      expect(refreshCellsSpy).toHaveBeenCalledWith({ force: true });
    });
  });
});
